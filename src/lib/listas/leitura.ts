import type { SupabaseClient } from '@supabase/supabase-js'
import { chaveTexto, montarMatriz, textosSemDePara, type GrupoMatriz, type ItemMatriz } from '@/lib/listas/matriz'

/** Leituras do módulo Fornecedores. Tudo é do Dono (a RLS devolve vazio para os outros). */

type Linha = Record<string, unknown>

export type ResumoLista = {
  id: string
  fornecedor: string
  recebidaEm: string
  ativa: boolean
  itens: number
  erros: number
}

export type RegraDePara = { id: string; texto: string; produto: string }
export type ErroDeLista = { id: string; listaId: string; fornecedor: string; recebidaEm: string; texto: string; motivo: string }

async function carregarDePara(supabase: SupabaseClient): Promise<RegraDePara[]> {
  const { data } = await supabase.from('depara').select('id, texto, produto').order('produto')
  return ((data ?? []) as Linha[]).map((l) => ({ id: l.id as string, texto: l.texto as string, produto: l.produto as string }))
}

const mapaDePara = (regras: RegraDePara[]) => new Map(regras.map((r) => [chaveTexto(r.texto), r.produto.trim()]))

/** Itens da lista ativa e da anterior de cada fornecedor. */
async function itensAtuaisEAnteriores(supabase: SupabaseClient) {
  const { data: listas } = await supabase
    .from('listas_fornecedor')
    .select('id, fornecedor_id, recebida_em, ativa, fornecedores(nome)')
    .order('recebida_em', { ascending: false })
    .limit(500)
  const atuais = new Map<string, Linha>()
  const anteriores = new Map<string, Linha>()
  for (const l of (listas ?? []) as Linha[]) {
    const f = l.fornecedor_id as string
    if (l.ativa) atuais.set(f, l)
    else if (atuais.has(f) && !anteriores.has(f)) anteriores.set(f, l)
  }
  const ids = [...atuais.values(), ...anteriores.values()].map((l) => l.id as string)
  if (!ids.length) return { atuais: [] as ItemMatriz[], anteriores: [] as ItemMatriz[] }
  const { data: itens } = await supabase
    .from('lista_itens')
    .select('lista_id, modelo_texto, cor, condicao, regiao, bateria, preco, categoria')
    .in('lista_id', ids)
    .limit(20000)
  const porLista = new Map([...atuais.values(), ...anteriores.values()].map((l) => [l.id as string, l]))
  const paraItem = (i: Linha): ItemMatriz => {
    const l = porLista.get(i.lista_id as string)!
    return {
      fornecedorId: l.fornecedor_id as string,
      fornecedor: (l.fornecedores as { nome: string } | null)?.nome ?? '—',
      recebidaEm: l.recebida_em as string,
      modeloTexto: i.modelo_texto as string,
      cor: i.cor as string,
      condicao: i.condicao as string,
      regiao: i.regiao as string,
      bateria: i.bateria === null ? null : Number(i.bateria),
      preco: Number(i.preco),
      categoria: i.categoria as 'iphone' | 'outro',
    }
  }
  const todos = (itens ?? []) as Linha[]
  const idsAtuais = new Set([...atuais.values()].map((l) => l.id as string))
  return {
    atuais: todos.filter((i) => idsAtuais.has(i.lista_id as string)).map(paraItem),
    anteriores: todos.filter((i) => !idsAtuais.has(i.lista_id as string)).map(paraItem),
  }
}

export async function carregarMatrizCom(supabase: SupabaseClient): Promise<{ grupos: GrupoMatriz[]; fornecedores: string[]; semDePara: number }> {
  const [{ atuais, anteriores }, regras] = await Promise.all([itensAtuaisEAnteriores(supabase), carregarDePara(supabase)])
  const depara = mapaDePara(regras)
  return {
    grupos: montarMatriz(atuais, anteriores, depara),
    fornecedores: [...new Set(atuais.map((i) => i.fornecedor))].sort(),
    semDePara: textosSemDePara(atuais, depara).length,
  }
}

export async function carregarDeParaCom(supabase: SupabaseClient) {
  const [{ atuais }, regras] = await Promise.all([itensAtuaisEAnteriores(supabase), carregarDePara(supabase)])
  const produtos = [...new Set([...regras.map((r) => r.produto), ...atuais.map((i) => i.modeloTexto.trim())])].sort((a, b) =>
    a.localeCompare(b, 'pt-BR', { numeric: true }),
  )
  return { regras, pendentes: textosSemDePara(atuais, mapaDePara(regras)), produtos }
}

export async function listarListasCom(supabase: SupabaseClient): Promise<ResumoLista[]> {
  const { data } = await supabase
    .from('listas_fornecedor')
    .select('id, recebida_em, ativa, fornecedores(nome), lista_itens(count), lista_erros(count)')
    .order('recebida_em', { ascending: false })
    .limit(200)
  const contar = (v: unknown) => ((v as { count: number }[] | null)?.[0]?.count ?? 0) as number
  return ((data ?? []) as Linha[]).map((l) => ({
    id: l.id as string,
    fornecedor: (l.fornecedores as { nome: string } | null)?.nome ?? '—',
    recebidaEm: l.recebida_em as string,
    ativa: l.ativa as boolean,
    itens: contar(l.lista_itens),
    erros: contar(l.lista_erros),
  }))
}

export async function listarErrosCom(supabase: SupabaseClient): Promise<ErroDeLista[]> {
  const { data } = await supabase
    .from('lista_erros')
    .select('id, lista_id, texto, motivo, listas_fornecedor!inner(recebida_em, ativa, fornecedores(nome))')
    .eq('resolvido', false)
    .eq('listas_fornecedor.ativa', true)
    .limit(200)
  return ((data ?? []) as Linha[]).map((e) => {
    const l = e.listas_fornecedor as { recebida_em: string; fornecedores: { nome: string } | null }
    return {
      id: e.id as string,
      listaId: e.lista_id as string,
      fornecedor: l.fornecedores?.nome ?? '—',
      recebidaEm: l.recebida_em,
      texto: e.texto as string,
      motivo: e.motivo as string,
    }
  })
}
