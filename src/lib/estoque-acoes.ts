import type { z } from 'zod'
import type { Dependencias } from '@/lib/os'
import { erroDoBanco, primeiroErro, type Resultado } from '@/lib/resultado'
import { esquemaAparelho, esquemaEntrada, esquemaFornecedor, esquemaItemEstoque, esquemaSaida } from '@/lib/validacoes'

/**
 * Gravações do estoque. Nesta fase só o Dono grava (a RLS e as funções do banco garantem; aqui só se
 * evita a ida ao banco). Entrada e saída passam pelas funções `registrar_entrada` / `registrar_saida`.
 */

export const SO_DONO_ESTOQUE = 'Só o Dono altera o estoque.'
const ACESSO_NEGADO = { ok: false, erro: 'Acesso negado' } as const
const OK = { ok: true } as const

export type DadosItem = z.input<typeof esquemaItemEstoque>
export type DadosAparelho = z.input<typeof esquemaAparelho>
export type DadosEntrada = z.input<typeof esquemaEntrada>
export type DadosSaida = z.input<typeof esquemaSaida>
export type DadosFornecedor = z.input<typeof esquemaFornecedor>

async function dono(deps: Dependencias) {
  const membro = await deps.membroDaSessao()
  if (!membro) return { erro: ACESSO_NEGADO }
  if (membro.perfil !== 'dono') return { erro: { ok: false, erro: SO_DONO_ESTOQUE } as const }
  return { membro }
}

/** Cria (id nulo) ou edita o cadastro de um item. A quantidade não passa por aqui. */
export async function salvarItemCom(
  deps: Dependencias,
  id: string | null,
  dados: DadosItem,
): Promise<Resultado & { id?: string }> {
  const lido = esquemaItemEstoque.safeParse(dados)
  if (!lido.success) return { ok: false, erro: primeiroErro(lido.error) }
  const d = await dono(deps)
  if (d.erro) return d.erro
  const v = lido.data
  const linha = {
    tipo: v.tipo,
    nome: v.nome,
    estoque_minimo: v.estoqueMinimo,
    preco_venda: v.precoVenda ?? null,
    ativo: v.ativo,
  }
  const consulta = id
    ? deps.supabase.from('estoque_itens').update(linha).eq('id', id).eq('loja_id', d.membro.lojaId).select('id')
    : deps.supabase.from('estoque_itens').insert({ ...linha, loja_id: d.membro.lojaId }).select('id')
  const { data, error } = await consulta
  if (error) return error.code === '23505' ? { ok: false, erro: 'Já existe um item com esse nome.' } : erroDoBanco(error)
  const novo = (data as { id: string }[] | null)?.[0]?.id
  return novo ? { ok: true, id: novo } : { ok: false, erro: 'Item não encontrado' }
}

export async function salvarAparelhoCom(deps: Dependencias, id: string, dados: DadosAparelho): Promise<Resultado> {
  const lido = esquemaAparelho.safeParse(dados)
  if (!lido.success) return { ok: false, erro: primeiroErro(lido.error) }
  if (!id) return { ok: false, erro: 'Dados inválidos' }
  const d = await dono(deps)
  if (d.erro) return d.erro
  const v = lido.data
  const { data, error } = await deps.supabase
    .from('aparelhos')
    .update({
      marca: v.marca,
      modelo: v.modelo,
      cor: v.cor ?? null,
      armazenamento: v.armazenamento ?? null,
      condicao: v.condicao,
      bateria: v.bateria ?? null,
      imei: v.imei ?? null,
      preco_venda: v.precoVenda ?? null,
      situacao: v.situacao,
      observacao: v.observacao ?? null,
    })
    .eq('id', id)
    .eq('loja_id', d.membro.lojaId)
    .select('id')
  if (error) return error.code === '23505' ? { ok: false, erro: 'Já existe outro aparelho com esse IMEI no estoque.' } : erroDoBanco(error)
  return data?.length ? OK : { ok: false, erro: 'Aparelho não encontrado' }
}

/** Linhas no formato que `registrar_entrada` espera. */
export function linhasParaBanco(linhas: z.output<typeof esquemaEntrada>['linhas']) {
  return linhas.map((l) =>
    l.tipo === 'item'
      ? { tipo: 'item', item_id: l.itemId || null, nome: l.nome ?? null, tipo_item: l.tipoItem ?? null, quantidade: l.quantidade, custo: l.custo ?? null }
      : {
          tipo: 'aparelho',
          marca: l.marca,
          modelo: l.modelo,
          cor: l.cor ?? null,
          armazenamento: l.armazenamento ?? null,
          condicao: l.condicao,
          bateria: l.bateria ?? null,
          imei: l.imei ?? null,
          preco_venda: l.precoVenda ?? null,
          situacao: l.situacao,
          custo: l.custo,
        },
  )
}

export async function registrarEntradaCom(deps: Dependencias, dados: DadosEntrada): Promise<Resultado> {
  const lido = esquemaEntrada.safeParse(dados)
  if (!lido.success) return { ok: false, erro: primeiroErro(lido.error) }
  const d = await dono(deps)
  if (d.erro) return d.erro
  const v = lido.data
  const { error } = await deps.supabase.rpc('registrar_entrada', {
    p_motivo: v.motivo,
    p_fornecedor: v.motivo === 'compra' ? v.fornecedorId : null,
    p_data: v.data ?? null,
    p_forma: v.motivo === 'compra' ? (v.formaPagamento ?? null) : null,
    p_observacao: v.observacao ?? null,
    p_itens: linhasParaBanco(v.linhas),
  })
  return error ? erroDoBanco(error) : OK
}

export async function registrarSaidaCom(
  deps: Dependencias,
  alvo: { itemId?: string; aparelhoId?: string },
  dados: DadosSaida,
): Promise<Resultado> {
  const lido = esquemaSaida.safeParse(dados)
  if (!lido.success) return { ok: false, erro: primeiroErro(lido.error) }
  if (!alvo.itemId === !alvo.aparelhoId) return { ok: false, erro: 'Dados inválidos' }
  const d = await dono(deps)
  if (d.erro) return d.erro
  const v = lido.data
  const { error } = await deps.supabase.rpc('registrar_saida', {
    p_item: alvo.itemId ?? null,
    p_aparelho: alvo.aparelhoId ?? null,
    p_quantidade: alvo.itemId ? v.quantidade : null,
    p_motivo: v.motivo,
    p_observacao: v.observacao ?? null,
  })
  return error ? erroDoBanco(error) : OK
}

export async function salvarFornecedorCom(
  deps: Dependencias,
  id: string | null,
  dados: DadosFornecedor,
): Promise<Resultado & { id?: string }> {
  const lido = esquemaFornecedor.safeParse(dados)
  if (!lido.success) return { ok: false, erro: primeiroErro(lido.error) }
  const d = await dono(deps)
  if (d.erro) return d.erro
  const linha = { nome: lido.data.nome, telefones: lido.data.telefones, ativo: lido.data.ativo }
  const { data, error } = id
    ? await deps.supabase.from('fornecedores').update(linha).eq('id', id).eq('loja_id', d.membro.lojaId).select('id')
    : await deps.supabase.from('fornecedores').insert({ ...linha, loja_id: d.membro.lojaId }).select('id')
  if (error) return erroDoBanco(error)
  const novo = (data as { id: string }[] | null)?.[0]?.id
  return novo ? { ok: true, id: novo } : { ok: false, erro: 'Fornecedor não encontrado' }
}

/** Abre a OS interna de conserto de um aparelho do estoque. Qualquer perfil (não envolve custo). */
export async function abrirOSAparelhoCom(
  deps: Dependencias,
  aparelhoId: string,
  defeito: string,
): Promise<Resultado & { id?: string }> {
  if (!aparelhoId) return { ok: false, erro: 'Dados inválidos' }
  if (!defeito.trim()) return { ok: false, erro: 'Descreva o que precisa ser feito no aparelho.' }
  const membro = await deps.membroDaSessao()
  if (!membro) return ACESSO_NEGADO
  const { data, error } = await deps.supabase.rpc('abrir_os_aparelho', { aparelho: aparelhoId, defeito: defeito.trim() })
  if (error) return erroDoBanco(error)
  return { ok: true, id: data as string }
}
