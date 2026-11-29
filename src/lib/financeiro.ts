import type { SupabaseClient } from '@supabase/supabase-js'
import type { Dependencias } from '@/lib/os'
import { erroDoBanco, type Resultado } from '@/lib/resultado'

/**
 * Financeiro (spec §12, regras do §13.1). Tudo é do Dono. Competência no fuso de São Paulo
 * (UTC−3 fixo desde 2019): OS na entrega, devolução no que foi recebido, venda na data da venda.
 */

export type Periodo = { mes: string; inicio: string; fim: string; rotulo: string; anterior: string; proximo: string }

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const doisDigitos = (n: number) => String(n).padStart(2, '0')

/** Mês do filtro ("2026-11"); valor inválido ou ausente vira o mês corrente em São Paulo. */
export function periodoDoMes(mes: string | undefined, agora: Date = new Date()): Periodo {
  let ano: number
  let m: number
  const lido = /^(\d{4})-(\d{2})$/.exec(mes ?? '')
  if (lido && Number(lido[2]) >= 1 && Number(lido[2]) <= 12) {
    ano = Number(lido[1])
    m = Number(lido[2])
  } else {
    const sp = new Date(agora.getTime() - 3 * 3600_000)
    ano = sp.getUTCFullYear()
    m = sp.getUTCMonth() + 1
  }
  const ultimo = new Date(Date.UTC(ano, m, 0)).getUTCDate()
  const ant = m === 1 ? `${ano - 1}-12` : `${ano}-${doisDigitos(m - 1)}`
  const prox = m === 12 ? `${ano + 1}-01` : `${ano}-${doisDigitos(m + 1)}`
  return {
    mes: `${ano}-${doisDigitos(m)}`,
    inicio: `${ano}-${doisDigitos(m)}-01`,
    fim: `${ano}-${doisDigitos(m)}-${doisDigitos(ultimo)}`,
    rotulo: `${MESES[m - 1]} de ${ano}`,
    anterior: ant,
    proximo: prox,
  }
}

/** Instantes (com fuso de São Paulo) que cobrem o período, para filtrar colunas timestamptz. */
export const limitesDoPeriodo = (p: Periodo) => ({ de: `${p.inicio}T00:00:00-03:00`, ate: `${p.fim}T23:59:59.999-03:00` })

export type ComissaoTecnico = { membroId: string; nome: string; devidoPeriodo: number; pagoPeriodo: number; saldo: number }

export type Resumo = {
  receitaOS: number
  quantidadeOS: number
  receitaDevolucoes: number
  receitaVendas: number
  quantidadeVendas: number
  entrou: number
  custoPecas: number
  custoItens: number
  comissoes: number
  despesas: number
  compras: number
  sobrou: number
  /** Quanto sobrou sobre o que entrou, em % (null sem entrada). */
  percentual: number | null
  porTecnico: ComissaoTecnico[]
}

const n = (v: unknown) => Number(v ?? 0) || 0
const reais = (v: number) => Math.round(v * 100) / 100

/** Monta o resumo a partir do JSON de `resumo_financeiro`. */
export function calcularResumo(j: Record<string, unknown>): Resumo {
  const os = (j.os ?? {}) as Record<string, unknown>
  const dev = (j.devolucoes ?? {}) as Record<string, unknown>
  const ven = (j.vendas ?? {}) as Record<string, unknown>
  const entrou = reais(n(os.receita) + n(dev.receita) + n(ven.receita))
  const custoPecas = n(os.custo)
  const custoItens = n(ven.custo)
  const comissoes = n(os.comissao)
  const despesas = n(j.despesas)
  const sobrou = reais(entrou - custoPecas - custoItens - comissoes - despesas)
  return {
    receitaOS: n(os.receita),
    quantidadeOS: n(os.quantidade),
    receitaDevolucoes: n(dev.receita),
    receitaVendas: n(ven.receita),
    quantidadeVendas: n(ven.quantidade),
    entrou,
    custoPecas,
    custoItens,
    comissoes,
    despesas,
    compras: n(j.compras),
    sobrou,
    percentual: entrou > 0 ? Math.round((sobrou / entrou) * 1000) / 10 : null,
    porTecnico: ((j.comissoes ?? []) as Record<string, unknown>[]).map((c) => ({
      membroId: c.membro_id as string,
      nome: c.nome as string,
      devidoPeriodo: n(c.devido_periodo),
      pagoPeriodo: n(c.pago_periodo),
      saldo: n(c.saldo),
    })),
  }
}

export async function carregarResumoCom(supabase: SupabaseClient, p: Periodo): Promise<Resumo | null> {
  const { data, error } = await supabase.rpc('resumo_financeiro', { p_inicio: p.inicio, p_fim: p.fim })
  if (error || !data) return null
  return calcularResumo(data as Record<string, unknown>)
}

type Linha = Record<string, unknown>

export type LucroOS = {
  id: string
  numero: number
  aparelho: string
  total: number
  custo: number
  comissao: number
  lucro: number
  data: string
  /** OS original, quando esta é uma OS de garantia que não pôde ser juntada (original fora do mês). */
  garantiaDe: { id: string; numero: number } | null
  /** Números das OS de garantia cujo custo já está somado nesta linha. */
  garantias: number[]
}

/**
 * OS de garantia (spec 8.7): o custo dela soma ao serviço original. Se a original está na lista (mesmo
 * mês), a garantia some e o custo/lucro entram na linha da original; se não está, a garantia fica como
 * linha própria marcada com o número da original.
 */
export function juntarGarantias(linhas: LucroOS[]): LucroOS[] {
  const porId = new Map(linhas.map((l) => [l.id, { ...l, garantias: [...l.garantias] }]))
  for (const l of linhas) {
    if (!l.garantiaDe) continue
    const original = porId.get(l.garantiaDe.id)
    if (!original) continue
    original.custo = reais(original.custo + l.custo)
    original.comissao = reais(original.comissao + l.comissao)
    original.lucro = reais(original.lucro + l.lucro)
    original.garantias.push(l.numero)
    porId.delete(l.id)
  }
  return linhas.filter((l) => porId.has(l.id)).map((l) => porId.get(l.id)!)
}

export async function lucroPorOSCom(supabase: SupabaseClient, p: Periodo): Promise<LucroOS[]> {
  const { de, ate } = limitesDoPeriodo(p)
  const { data } = await supabase
    .from('os_fechamento')
    .select('os_id, total, custo_pecas, comissao, lucro, fechado_em, ordens_servico(numero, marca, modelo, garantia_de)')
    .gte('fechado_em', de)
    .lte('fechado_em', ate)
    .order('fechado_em', { ascending: false })
    .limit(500)
  const linhas = (data ?? []) as Linha[]
  // Números das OS originais (podem ser de outro mês).
  const origens = [...new Set(linhas.map((l) => (l.ordens_servico as { garantia_de: string | null } | null)?.garantia_de).filter((x): x is string => !!x))]
  const numeros = new Map<string, number>()
  if (origens.length) {
    const { data: os } = await supabase.from('ordens_servico').select('id, numero').in('id', origens)
    for (const o of (os ?? []) as Linha[]) numeros.set(o.id as string, Number(o.numero))
  }
  return juntarGarantias(
    linhas.map((l) => {
      const o = l.ordens_servico as { numero: number; marca: string | null; modelo: string | null; garantia_de: string | null } | null
      return {
        id: l.os_id as string,
        numero: o?.numero ?? 0,
        aparelho: [o?.marca, o?.modelo].filter(Boolean).join(' ') || '—',
        total: n(l.total),
        custo: n(l.custo_pecas),
        comissao: n(l.comissao),
        lucro: n(l.lucro),
        data: l.fechado_em as string,
        garantiaDe: o?.garantia_de ? { id: o.garantia_de, numero: numeros.get(o.garantia_de) ?? 0 } : null,
        garantias: [],
      }
    }),
  )
}

export type LucroVenda = { id: string; numero: number; total: number; custo: number; lucro: number; data: string }
export type LucroModelo = { modelo: string; quantidade: number; receita: number; custo: number; lucro: number }

/**
 * Vendas concluídas do período com lucro, e lucro por modelo de aparelho vendido. O desconto da venda
 * é dividido entre os itens na proporção do preço.
 */
export async function lucroDasVendasCom(supabase: SupabaseClient, p: Periodo): Promise<{ vendas: LucroVenda[]; modelos: LucroModelo[] }> {
  const { de, ate } = limitesDoPeriodo(p)
  const { data } = await supabase
    .from('vendas')
    .select(
      'id, numero, subtotal, desconto, total, criado_em, venda_itens(quantidade, preco_unitario, aparelhos(marca, modelo), venda_itens_custo(custo_unitario))',
    )
    .eq('status', 'concluida')
    .gte('criado_em', de)
    .lte('criado_em', ate)
    .order('criado_em', { ascending: false })
    .limit(500)
  const vendas: LucroVenda[] = []
  const modelos = new Map<string, LucroModelo>()
  for (const v of (data ?? []) as Linha[]) {
    const subtotal = n(v.subtotal)
    const desconto = n(v.desconto)
    let custoVenda = 0
    for (const i of (v.venda_itens ?? []) as Linha[]) {
      const c = i.venda_itens_custo as { custo_unitario: number } | { custo_unitario: number }[] | null
      const unit = n(Array.isArray(c) ? c[0]?.custo_unitario : c?.custo_unitario)
      const qtd = n(i.quantidade)
      custoVenda += qtd * unit
      const ap = i.aparelhos as { marca: string; modelo: string } | null
      if (!ap) continue
      const bruto = qtd * n(i.preco_unitario)
      const receita = subtotal > 0 ? bruto - (desconto * bruto) / subtotal : bruto
      const chave = `${ap.marca} ${ap.modelo}`
      const m = modelos.get(chave) ?? { modelo: chave, quantidade: 0, receita: 0, custo: 0, lucro: 0 }
      m.quantidade += qtd
      m.receita = reais(m.receita + receita)
      m.custo = reais(m.custo + qtd * unit)
      m.lucro = reais(m.receita - m.custo)
      modelos.set(chave, m)
    }
    const total = n(v.total)
    vendas.push({ id: v.id as string, numero: v.numero as number, total, custo: reais(custoVenda), lucro: reais(total - custoVenda), data: v.criado_em as string })
  }
  return { vendas, modelos: [...modelos.values()].sort((a, b) => b.lucro - a.lucro) }
}

export type Despesa = { id: string; data: string; descricao: string; categoria: 'fixa' | 'variavel'; valor: number }

export async function despesasDoPeriodoCom(supabase: SupabaseClient, p: Periodo): Promise<Despesa[]> {
  const { data } = await supabase
    .from('despesas')
    .select('id, data, descricao, categoria, valor')
    .gte('data', p.inicio)
    .lte('data', p.fim)
    .order('data', { ascending: false })
  return ((data ?? []) as Linha[]).map((d) => ({
    id: d.id as string,
    data: d.data as string,
    descricao: d.descricao as string,
    categoria: d.categoria as 'fixa' | 'variavel',
    valor: n(d.valor),
  }))
}

// Ações -------------------------------------------------------------------------------

export const SO_DONO_FINANCEIRO = 'Só o Dono mexe no financeiro.'

async function dono(deps: Dependencias) {
  const membro = await deps.membroDaSessao()
  if (!membro) return { erro: { ok: false, erro: 'Acesso negado' } as const }
  if (membro.perfil !== 'dono') return { erro: { ok: false, erro: SO_DONO_FINANCEIRO } as const }
  return { membro }
}

const DATA = /^\d{4}-\d{2}-\d{2}$/

export async function salvarDespesaCom(
  deps: Dependencias,
  dados: { data: string; descricao: string; categoria: string; valor: number },
): Promise<Resultado> {
  const descricao = dados.descricao.trim()
  if (!DATA.test(dados.data)) return { ok: false, erro: 'Informe a data da despesa.' }
  if (!descricao || descricao.length > 120) return { ok: false, erro: 'Descreva a despesa (até 120 caracteres).' }
  if (dados.categoria !== 'fixa' && dados.categoria !== 'variavel') return { ok: false, erro: 'Escolha fixa ou variável.' }
  if (!(dados.valor > 0)) return { ok: false, erro: 'Informe o valor da despesa.' }
  const d = await dono(deps)
  if (d.erro) return d.erro
  const { error } = await deps.supabase
    .from('despesas')
    .insert({ loja_id: d.membro.lojaId, data: dados.data, descricao, categoria: dados.categoria, valor: dados.valor })
  return error ? erroDoBanco(error) : { ok: true }
}

export async function removerDespesaCom(deps: Dependencias, id: string): Promise<Resultado> {
  if (!id) return { ok: false, erro: 'Dados inválidos' }
  const d = await dono(deps)
  if (d.erro) return d.erro
  const { error } = await deps.supabase.from('despesas').delete().eq('id', id).eq('loja_id', d.membro.lojaId)
  return error ? erroDoBanco(error) : { ok: true }
}

export async function pagarComissaoCom(
  deps: Dependencias,
  dados: { membroId: string; valor: number; data: string; observacao?: string },
): Promise<Resultado> {
  if (!dados.membroId) return { ok: false, erro: 'Dados inválidos' }
  if (!(dados.valor > 0)) return { ok: false, erro: 'Informe o valor pago.' }
  if (!DATA.test(dados.data)) return { ok: false, erro: 'Informe a data do pagamento.' }
  const d = await dono(deps)
  if (d.erro) return d.erro
  const { error } = await deps.supabase.rpc('registrar_pagamento_comissao', {
    p_membro: dados.membroId,
    p_valor: dados.valor,
    p_data: dados.data,
    p_observacao: dados.observacao ?? null,
  })
  return error ? erroDoBanco(error) : { ok: true }
}

// Comissão do próprio técnico (só com a opção ligada pelo Dono) ------------------------

export type MinhaComissao = {
  ganhou: number
  pago: number
  saldo: number
  os: { numero: number; comissao: number; data: string }[]
}

export async function minhaComissaoCom(supabase: SupabaseClient, p: Periodo): Promise<MinhaComissao | null> {
  const { data, error } = await supabase.rpc('minha_comissao', { p_inicio: p.inicio, p_fim: p.fim })
  if (error || !data) return null
  const j = data as Record<string, unknown>
  return {
    ganhou: n(j.ganhou_periodo),
    pago: n(j.pago_periodo),
    saldo: n(j.saldo),
    os: ((j.os ?? []) as Record<string, unknown>[]).map((o) => ({ numero: Number(o.numero), comissao: n(o.comissao), data: o.fechado_em as string })),
  }
}

// Lucro por serviço do catálogo (spec §12) ---------------------------------------------

export type LucroServico = { servico: string; vezes: number; receita: number; lucro: number }
export const FORA_DO_CATALOGO = 'Fora do catálogo'

/**
 * Regra de rateio: o lucro de cada OS (já com o custo das garantias dela) é dividido entre os itens do
 * orçamento aprovado, na proporção do valor de cada item (quantidade × preço). Itens sem serviço do
 * catálogo ficam juntos em "Fora do catálogo". OS sem itens no orçamento (interna, garantia) não entram.
 */
export function lucroPorServico(oss: { lucro: number; itens: { servico: string | null; valor: number }[] }[]): LucroServico[] {
  const porServico = new Map<string, LucroServico>()
  for (const os of oss) {
    const soma = os.itens.reduce((s, i) => s + i.valor, 0)
    if (soma <= 0) continue
    for (const i of os.itens) {
      const nome = i.servico ?? FORA_DO_CATALOGO
      const s = porServico.get(nome) ?? { servico: nome, vezes: 0, receita: 0, lucro: 0 }
      s.vezes++
      s.receita = reais(s.receita + i.valor)
      s.lucro = reais(s.lucro + (os.lucro * i.valor) / soma)
      porServico.set(nome, s)
    }
  }
  return [...porServico.values()].sort((a, b) => b.lucro - a.lucro)
}

export async function lucroPorServicoCom(supabase: SupabaseClient, oss: LucroOS[]): Promise<LucroServico[]> {
  if (!oss.length) return []
  const { data } = await supabase
    .from('os_orcamentos')
    .select('os_id, os_orcamento_itens(servico_id, quantidade, preco_unitario)')
    .eq('status', 'aprovado')
    .in('os_id', oss.map((o) => o.id))
  const orcamentos = (data ?? []) as Linha[]
  const ids = [
    ...new Set(
      orcamentos.flatMap((o) => ((o.os_orcamento_itens ?? []) as Linha[]).map((i) => i.servico_id as string | null)).filter((x): x is string => !!x),
    ),
  ]
  const nomes = new Map<string, string>()
  if (ids.length) {
    const { data: s } = await supabase.from('servicos').select('id, nome').in('id', ids)
    for (const l of (s ?? []) as Linha[]) nomes.set(l.id as string, l.nome as string)
  }
  const itensPorOS = new Map(
    orcamentos.map((o) => [
      o.os_id as string,
      ((o.os_orcamento_itens ?? []) as Linha[]).map((i) => ({
        servico: i.servico_id ? (nomes.get(i.servico_id as string) ?? FORA_DO_CATALOGO) : null,
        valor: n(i.quantidade) * n(i.preco_unitario),
      })),
    ]),
  )
  return lucroPorServico(oss.map((o) => ({ lucro: o.lucro, itens: itensPorOS.get(o.id) ?? [] })))
}
