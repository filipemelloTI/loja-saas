import type { SupabaseClient } from '@supabase/supabase-js'
import type { Perfil } from '@/lib/tipos'

/**
 * Estoque (spec §9). Custo só é lido para o Dono: para os outros perfis os campos de custo vêm `null`
 * (e a RLS devolveria vazio de qualquer jeito).
 */

export type TipoItem = 'peca' | 'acessorio'
export type SituacaoAparelho = 'em_preparacao' | 'disponivel' | 'reservado' | 'vendido' | 'baixado'
export type MotivoEntrada = 'compra' | 'inventario' | 'devolucao_cliente'
export type MotivoSaida = 'perda' | 'devolucao_fornecedor' | 'ajuste'
export type Motivo = MotivoEntrada | MotivoSaida | 'venda' | 'os' | 'troca'

export const ROTULO_TIPO_ITEM: Record<TipoItem, string> = { peca: 'Peça', acessorio: 'Acessório' }
export const ROTULO_SITUACAO: Record<SituacaoAparelho, string> = {
  em_preparacao: 'Em preparação',
  disponivel: 'Disponível',
  reservado: 'Reservado',
  vendido: 'Vendido',
  baixado: 'Baixado',
}
export const ROTULO_MOTIVO: Record<Motivo, string> = {
  compra: 'Compra',
  inventario: 'Inventário',
  devolucao_cliente: 'Devolução de cliente',
  perda: 'Perda ou defeito',
  devolucao_fornecedor: 'Devolução ao fornecedor',
  ajuste: 'Ajuste',
  venda: 'Venda',
  os: 'Usada em OS',
  troca: 'Troca',
}
export const MOTIVOS_SAIDA: MotivoSaida[] = ['perda', 'devolucao_fornecedor', 'ajuste']

export type ItemEstoque = {
  id: string
  tipo: TipoItem
  nome: string
  quantidade: number
  estoqueMinimo: number
  precoVenda: number | null
  ativo: boolean
  custoMedio: number | null
}

export type Aparelho = {
  id: string
  marca: string
  modelo: string
  cor: string | null
  armazenamento: string | null
  condicao: 'novo' | 'seminovo'
  bateria: number | null
  imei: string | null
  precoVenda: number | null
  situacao: SituacaoAparelho
  observacao: string | null
  entradaEm: string
  custo: number | null
}

export type Movimento = {
  id: string
  itemId: string | null
  aparelhoId: string | null
  descricao: string
  direcao: 'entrada' | 'saida'
  motivo: Motivo
  quantidade: number
  observacao: string | null
  quem: string | null
  criadoEm: string
  custoUnitario: number | null
}

export type Fornecedor = { id: string; nome: string; telefones: string[]; ativo: boolean }

/** Pedir reposição: só itens com mínimo definido, ao chegar nele. */
export function repor(item: Pick<ItemEstoque, 'quantidade' | 'estoqueMinimo' | 'ativo'>): boolean {
  return item.ativo && item.estoqueMinimo > 0 && item.quantidade <= item.estoqueMinimo
}

export const DIAS_PARADO = 30

/** Aparelho à venda há mais de 30 dias (spec §13). */
export function parado(aparelho: Pick<Aparelho, 'situacao' | 'entradaEm'>, hoje: Date = new Date()): boolean {
  if (aparelho.situacao !== 'disponivel') return false
  const dias = (hoje.getTime() - new Date(aparelho.entradaEm).getTime()) / 86_400_000
  return dias > DIAS_PARADO
}

export function emEstoque(a: Pick<Aparelho, 'situacao'>): boolean {
  return a.situacao === 'em_preparacao' || a.situacao === 'disponivel' || a.situacao === 'reservado'
}

export function totalEntrada(linhas: { quantidade?: number; custo?: number }[]): number {
  return Math.round(linhas.reduce((s, l) => s + (l.quantidade ?? 1) * (l.custo ?? 0), 0) * 100) / 100
}

export function descreverAparelho(a: Pick<Aparelho, 'marca' | 'modelo' | 'armazenamento' | 'cor'>): string {
  return [a.marca, a.modelo, a.armazenamento, a.cor].filter(Boolean).join(' · ')
}

type Linha = Record<string, unknown>
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v))

function paraItem(l: Linha, custos: Map<string, number>): ItemEstoque {
  return {
    id: l.id as string,
    tipo: l.tipo as TipoItem,
    nome: l.nome as string,
    quantidade: l.quantidade as number,
    estoqueMinimo: l.estoque_minimo as number,
    precoVenda: num(l.preco_venda),
    ativo: l.ativo as boolean,
    custoMedio: custos.get(l.id as string) ?? null,
  }
}

function paraAparelho(l: Linha, custos: Map<string, number>): Aparelho {
  return {
    id: l.id as string,
    marca: l.marca as string,
    modelo: l.modelo as string,
    cor: (l.cor as string) ?? null,
    armazenamento: (l.armazenamento as string) ?? null,
    condicao: l.condicao as 'novo' | 'seminovo',
    bateria: num(l.bateria),
    imei: (l.imei as string) ?? null,
    precoVenda: num(l.preco_venda),
    situacao: l.situacao as SituacaoAparelho,
    observacao: (l.observacao as string) ?? null,
    entradaEm: l.entrada_em as string,
    custo: custos.get(l.id as string) ?? null,
  }
}

const COLUNAS_ITEM = 'id, tipo, nome, quantidade, estoque_minimo, preco_venda, ativo'
const COLUNAS_APARELHO =
  'id, marca, modelo, cor, armazenamento, condicao, bateria, imei, preco_venda, situacao, observacao, entrada_em'

async function custosDe(supabase: SupabaseClient, tabela: string, chave: string, valor: string, ids: string[]) {
  if (!ids.length) return new Map<string, number>()
  const { data } = await supabase.from(tabela).select(`${chave}, ${valor}`).in(chave, ids)
  return new Map(((data ?? []) as unknown as Linha[]).map((l) => [l[chave] as string, Number(l[valor])]))
}

/** Itens e aparelhos ainda em estoque (aparelhos vendidos ou baixados ficam só no histórico). */
export async function carregarEstoqueCom(
  supabase: SupabaseClient,
  perfil: Perfil,
): Promise<{ itens: ItemEstoque[]; aparelhos: Aparelho[] }> {
  const [{ data: i }, { data: a }] = await Promise.all([
    supabase.from('estoque_itens').select(COLUNAS_ITEM).order('nome'),
    supabase
      .from('aparelhos')
      .select(COLUNAS_APARELHO)
      .in('situacao', ['em_preparacao', 'disponivel', 'reservado'])
      .order('entrada_em', { ascending: false }),
  ])
  const itens = (i ?? []) as Linha[]
  const aparelhos = (a ?? []) as Linha[]
  const dono = perfil === 'dono'
  const [ci, ca] = await Promise.all([
    dono ? custosDe(supabase, 'estoque_itens_custo', 'item_id', 'custo_medio', itens.map((l) => l.id as string)) : new Map(),
    dono ? custosDe(supabase, 'aparelhos_custo', 'aparelho_id', 'custo', aparelhos.map((l) => l.id as string)) : new Map(),
  ])
  return { itens: itens.map((l) => paraItem(l, ci)), aparelhos: aparelhos.map((l) => paraAparelho(l, ca)) }
}

export async function carregarItemCom(supabase: SupabaseClient, id: string, perfil: Perfil): Promise<ItemEstoque | null> {
  const { data } = await supabase.from('estoque_itens').select(COLUNAS_ITEM).eq('id', id).maybeSingle()
  if (!data) return null
  const custos = perfil === 'dono' ? await custosDe(supabase, 'estoque_itens_custo', 'item_id', 'custo_medio', [id]) : new Map()
  return paraItem(data as Linha, custos)
}

export async function carregarAparelhoCom(supabase: SupabaseClient, id: string, perfil: Perfil): Promise<Aparelho | null> {
  const { data } = await supabase.from('aparelhos').select(COLUNAS_APARELHO).eq('id', id).maybeSingle()
  if (!data) return null
  const custos = perfil === 'dono' ? await custosDe(supabase, 'aparelhos_custo', 'aparelho_id', 'custo', [id]) : new Map()
  return paraAparelho(data as Linha, custos)
}

/** Movimentos mais recentes primeiro; de um item, de um aparelho ou da loja toda. */
export async function carregarMovimentosCom(
  supabase: SupabaseClient,
  perfil: Perfil,
  filtro: { itemId?: string; aparelhoId?: string } = {},
  limite = 100,
): Promise<Movimento[]> {
  let consulta = supabase
    .from('estoque_movimentos')
    .select(
      'id, item_id, aparelho_id, direcao, motivo, quantidade, observacao, criado_por, criado_em, estoque_itens(nome), aparelhos(marca, modelo, armazenamento, cor)',
    )
    .order('criado_em', { ascending: false })
    .limit(limite)
  if (filtro.itemId) consulta = consulta.eq('item_id', filtro.itemId)
  if (filtro.aparelhoId) consulta = consulta.eq('aparelho_id', filtro.aparelhoId)
  const { data } = await consulta
  const linhas = (data ?? []) as Linha[]
  if (!linhas.length) return []

  const quem = new Set(linhas.map((l) => l.criado_por as string))
  const [{ data: membros }, custos] = await Promise.all([
    supabase.from('membros').select('user_id, nome').in('user_id', [...quem]),
    perfil === 'dono'
      ? custosDe(supabase, 'estoque_movimentos_custo', 'movimento_id', 'custo_unitario', linhas.map((l) => l.id as string))
      : Promise.resolve(new Map<string, number>()),
  ])
  const nomes = new Map(((membros ?? []) as Linha[]).map((m) => [m.user_id as string, m.nome as string]))

  return linhas.map((l) => {
    const item = l.estoque_itens as { nome: string } | null
    const ap = l.aparelhos as Pick<Aparelho, 'marca' | 'modelo' | 'armazenamento' | 'cor'> | null
    return {
      id: l.id as string,
      itemId: (l.item_id as string) ?? null,
      aparelhoId: (l.aparelho_id as string) ?? null,
      descricao: item?.nome ?? (ap ? descreverAparelho(ap) : '—'),
      direcao: l.direcao as 'entrada' | 'saida',
      motivo: l.motivo as Motivo,
      quantidade: l.quantidade as number,
      observacao: (l.observacao as string) ?? null,
      quem: nomes.get(l.criado_por as string) ?? null,
      criadoEm: l.criado_em as string,
      custoUnitario: custos.get(l.id as string) ?? null,
    }
  })
}

export async function carregarFornecedoresCom(supabase: SupabaseClient): Promise<Fornecedor[]> {
  const { data } = await supabase.from('fornecedores').select('id, nome, telefones, ativo').order('nome')
  return ((data ?? []) as Linha[]).map((l) => ({
    id: l.id as string,
    nome: l.nome as string,
    telefones: (l.telefones as string[]) ?? [],
    ativo: l.ativo as boolean,
  }))
}

/** Itens que a OS pode usar: ativos, com saldo e preço de venda. Nunca traz custo. */
export type ItemParaOS = { id: string; nome: string; quantidade: number; precoVenda: number | null }

export async function itensParaOSCom(supabase: SupabaseClient): Promise<ItemParaOS[]> {
  const { data } = await supabase
    .from('estoque_itens')
    .select('id, nome, quantidade, preco_venda')
    .eq('ativo', true)
    .order('nome')
  return ((data ?? []) as Linha[]).map((l) => ({
    id: l.id as string,
    nome: l.nome as string,
    quantidade: l.quantidade as number,
    precoVenda: num(l.preco_venda),
  }))
}

/** OS internas de conserto ligadas a um aparelho do estoque, mais recentes primeiro. */
export type Conserto = { id: string; numero: number; status: string; criadoEm: string }

export async function carregarConsertosCom(supabase: SupabaseClient, aparelhoId: string): Promise<Conserto[]> {
  const { data } = await supabase
    .from('ordens_servico')
    .select('id, numero, status, criado_em')
    .eq('aparelho_estoque_id', aparelhoId)
    .order('criado_em', { ascending: false })
  return ((data ?? []) as Linha[]).map((l) => ({
    id: l.id as string,
    numero: l.numero as number,
    status: l.status as string,
    criadoEm: l.criado_em as string,
  }))
}
