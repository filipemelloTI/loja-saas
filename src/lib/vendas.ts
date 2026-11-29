import type { SupabaseClient } from '@supabase/supabase-js'
import { descreverAparelho } from '@/lib/estoque'
import type { Perfil } from '@/lib/tipos'

/**
 * Vendas (spec §10.1). Custo e lucro só são lidos para o Dono: para os outros perfis vêm `null`
 * (e a RLS devolveria vazio de qualquer jeito).
 */

export type Vendavel =
  | { tipo: 'aparelho'; id: string; descricao: string; imei: string | null; condicao: 'novo' | 'seminovo'; precoVenda: number | null }
  | { tipo: 'item'; id: string; descricao: string; saldo: number; precoVenda: number | null }

export type ResumoVenda = {
  id: string
  numero: number
  criadoEm: string
  clienteNome: string | null
  total: number
  lucro: number | null
  cancelada: boolean
}

export type TrocaDaVenda = { aparelhoId: string; descricao: string; imei: string | null; bateria: number | null; valor: number; estado: string | null }

export type ItemDaVenda = {
  id: string
  descricao: string
  quantidade: number
  precoUnitario: number
  garantiaDias: number
  aparelhoId: string | null
  custoUnitario: number | null
}

export type PagamentoDaVenda = { forma: string; parcelas: number | null; valor: number }

export type VendaCompleta = {
  id: string
  numero: number
  criadoEm: string
  cliente: { id: string; nome: string; telefone: string } | null
  vendedor: string | null
  subtotal: number
  desconto: number
  total: number
  observacao: string | null
  itens: ItemDaVenda[]
  pagamentos: PagamentoDaVenda[]
  troca: TrocaDaVenda | null
  cancelada: { em: string; motivo: string | null } | null
  /** Só para o Dono. */
  custo: number | null
  lucro: number | null
}

export const ROTULO_FORMA: Record<string, string> = {
  pix: 'Pix',
  dinheiro: 'Dinheiro',
  debito: 'Débito',
  credito: 'Crédito',
  troca: 'Aparelho na troca',
}

export function rotuloPagamento(p: PagamentoDaVenda): string {
  const forma = ROTULO_FORMA[p.forma] ?? p.forma
  return p.forma === 'credito' && p.parcelas ? `${forma} em ${p.parcelas}x` : forma
}

const centavos = (v: number) => Math.round(v * 100)

/** Soma das linhas (aparelho conta 1). */
export function subtotalVenda(linhas: { quantidade?: number; preco: number }[]): number {
  return linhas.reduce((s, l) => s + (l.quantidade ?? 1) * centavos(l.preco), 0) / 100
}

/** Quanto falta pagar (positivo) ou sobra (negativo), em reais. */
export function saldoPagamento(total: number, pagamentos: { valor: number }[]): number {
  return (centavos(total) - pagamentos.reduce((s, p) => s + centavos(p.valor), 0)) / 100
}

/** Texto do prazo de garantia: "90 dias", "1 ano", "Sem garantia". */
export function textoGarantia(dias: number): string {
  if (dias <= 0) return 'Sem garantia'
  if (dias % 365 === 0) return dias === 365 ? '1 ano' : `${dias / 365} anos`
  return dias === 1 ? '1 dia' : `${dias} dias`
}

type Linha = Record<string, unknown>
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v))

/** O que pode ser vendido agora: aparelhos Disponíveis/Reservados e itens ativos com saldo. Sem custo. */
export async function carregarVendaveisCom(supabase: SupabaseClient): Promise<Vendavel[]> {
  const [{ data: a }, { data: i }] = await Promise.all([
    supabase
      .from('aparelhos')
      .select('id, marca, modelo, armazenamento, cor, imei, condicao, preco_venda')
      .in('situacao', ['disponivel', 'reservado'])
      .order('modelo'),
    supabase.from('estoque_itens').select('id, nome, quantidade, preco_venda').eq('ativo', true).gt('quantidade', 0).order('nome'),
  ])
  return [
    ...((a ?? []) as Linha[]).map(
      (l): Vendavel => ({
        tipo: 'aparelho',
        id: l.id as string,
        descricao: descreverAparelho(l as never),
        imei: (l.imei as string) ?? null,
        condicao: l.condicao as 'novo' | 'seminovo',
        precoVenda: num(l.preco_venda),
      }),
    ),
    ...((i ?? []) as Linha[]).map(
      (l): Vendavel => ({
        tipo: 'item',
        id: l.id as string,
        descricao: l.nome as string,
        saldo: l.quantidade as number,
        precoVenda: num(l.preco_venda),
      }),
    ),
  ]
}

async function custosPorVenda(supabase: SupabaseClient, vendaIds: string[]): Promise<Map<string, number>> {
  if (!vendaIds.length) return new Map()
  const { data } = await supabase
    .from('venda_itens')
    .select('venda_id, quantidade, venda_itens_custo(custo_unitario)')
    .in('venda_id', vendaIds)
  const custos = new Map<string, number>()
  for (const l of (data ?? []) as Linha[]) {
    const c = l.venda_itens_custo as { custo_unitario: number } | { custo_unitario: number }[] | null
    const unit = Array.isArray(c) ? c[0]?.custo_unitario : c?.custo_unitario
    if (unit === undefined || unit === null) continue
    const id = l.venda_id as string
    custos.set(id, (custos.get(id) ?? 0) + (l.quantidade as number) * Number(unit))
  }
  return custos
}

export async function listarVendasCom(supabase: SupabaseClient, perfil: Perfil, limite = 200): Promise<ResumoVenda[]> {
  const { data } = await supabase
    .from('vendas')
    .select('id, numero, criado_em, total, status, clientes(nome)')
    .order('criado_em', { ascending: false })
    .limit(limite)
  const linhas = (data ?? []) as Linha[]
  const custos = perfil === 'dono' ? await custosPorVenda(supabase, linhas.map((l) => l.id as string)) : new Map<string, number>()
  return linhas.map((l) => {
    const total = Number(l.total)
    const custo = custos.get(l.id as string)
    const cancelada = l.status === 'cancelada'
    return {
      id: l.id as string,
      numero: l.numero as number,
      criadoEm: l.criado_em as string,
      clienteNome: (l.clientes as { nome: string } | null)?.nome ?? null,
      total,
      // Venda cancelada não deu lucro: tudo voltou para o estoque.
      lucro: custo === undefined || cancelada ? null : Math.round((total - custo) * 100) / 100,
      cancelada,
    }
  })
}

export async function carregarVendaCom(supabase: SupabaseClient, id: string, perfil: Perfil): Promise<VendaCompleta | null> {
  const { data: v } = await supabase
    .from('vendas')
    .select(
      'id, numero, criado_em, subtotal, desconto, total, observacao, status, cancelada_em, motivo_cancelamento, clientes(id, nome, telefone), membros(nome)',
    )
    .eq('id', id)
    .maybeSingle()
  if (!v) return null
  const [{ data: itens }, { data: pags }, { data: trc }] = await Promise.all([
    supabase
      .from('venda_itens')
      .select('id, descricao, quantidade, preco_unitario, garantia_dias, aparelho_id')
      .eq('venda_id', id)
      .order('id'),
    supabase.from('venda_pagamentos').select('forma, parcelas, valor').eq('venda_id', id),
    supabase
      .from('venda_trocas')
      .select('aparelho_id, valor, estado, aparelhos(marca, modelo, armazenamento, cor, imei, bateria)')
      .eq('venda_id', id)
      .maybeSingle(),
  ])
  const linhas = (itens ?? []) as Linha[]
  let custos = new Map<string, number>()
  if (perfil === 'dono' && linhas.length) {
    const { data: c } = await supabase
      .from('venda_itens_custo')
      .select('venda_item_id, custo_unitario')
      .in('venda_item_id', linhas.map((l) => l.id as string))
    custos = new Map(((c ?? []) as Linha[]).map((l) => [l.venda_item_id as string, Number(l.custo_unitario)]))
  }
  const venda = v as Linha
  const total = Number(venda.total)
  const itensVenda: ItemDaVenda[] = linhas.map((l) => ({
    id: l.id as string,
    descricao: l.descricao as string,
    quantidade: l.quantidade as number,
    precoUnitario: Number(l.preco_unitario),
    garantiaDias: l.garantia_dias as number,
    aparelhoId: (l.aparelho_id as string) ?? null,
    custoUnitario: custos.get(l.id as string) ?? null,
  }))
  const custo = perfil === 'dono' ? Math.round(itensVenda.reduce((s, i) => s + i.quantidade * (i.custoUnitario ?? 0), 0) * 100) / 100 : null
  const cancelada = venda.status === 'cancelada'
  const t = trc as Linha | null
  const apTroca = t?.aparelhos as { marca: string; modelo: string; armazenamento: string | null; cor: string | null; imei: string | null; bateria: number | null } | null
  return {
    troca:
      t && apTroca
        ? {
            aparelhoId: t.aparelho_id as string,
            descricao: descreverAparelho(apTroca),
            imei: apTroca.imei,
            bateria: apTroca.bateria,
            valor: Number(t.valor),
            estado: (t.estado as string) ?? null,
          }
        : null,
    cancelada: cancelada ? { em: venda.cancelada_em as string, motivo: (venda.motivo_cancelamento as string) ?? null } : null,
    id: venda.id as string,
    numero: venda.numero as number,
    criadoEm: venda.criado_em as string,
    cliente: (venda.clientes as VendaCompleta['cliente']) ?? null,
    vendedor: (venda.membros as { nome: string } | null)?.nome ?? null,
    subtotal: Number(venda.subtotal),
    desconto: Number(venda.desconto),
    total,
    observacao: (venda.observacao as string) ?? null,
    itens: itensVenda,
    pagamentos: ((pags ?? []) as Linha[]).map((p) => ({ forma: p.forma as string, parcelas: num(p.parcelas), valor: Number(p.valor) })),
    custo,
    lucro: custo === null || cancelada ? null : Math.round((total - custo) * 100) / 100,
  }
}
