import 'server-only'
import {
  carregarAparelhoCom,
  carregarConsertosCom,
  carregarEstoqueCom,
  carregarFornecedoresCom,
  carregarItemCom,
  carregarMovimentosCom,
} from '@/lib/estoque'
import { perfilEfetivo } from '@/lib/guarda'
import { contextoAtual, exigirArea } from '@/lib/sessao'
import { criarClienteServidor } from '@/lib/supabase/servidor'

/** Leituras das telas de Estoque: confere a área e lê pelo cliente da sessão (a RLS isola a loja e o custo). */
async function base() {
  const ctx = await exigirArea('estoque')
  const perfil = perfilEfetivo(ctx) ?? 'atendente'
  // Grava quem é Dono e está fora do modo suporte.
  return { supabase: await criarClienteServidor(), perfil, podeGravar: perfil === 'dono' && !ctx.emSuporte }
}

export async function carregarEstoque() {
  const { supabase, perfil, podeGravar } = await base()
  return { ...(await carregarEstoqueCom(supabase, perfil)), perfil, podeGravar }
}

export async function carregarMovimentos() {
  const { supabase, perfil } = await base()
  return carregarMovimentosCom(supabase, perfil)
}

export async function carregarItem(id: string) {
  const { supabase, perfil, podeGravar } = await base()
  const [item, movimentos] = await Promise.all([
    carregarItemCom(supabase, id, perfil),
    carregarMovimentosCom(supabase, perfil, { itemId: id }, 50),
  ])
  return { item, movimentos, perfil, podeGravar }
}

export async function carregarAparelho(id: string) {
  const { supabase, perfil, podeGravar } = await base()
  const [aparelho, movimentos, consertos, ctx] = await Promise.all([
    carregarAparelhoCom(supabase, id, perfil),
    carregarMovimentosCom(supabase, perfil, { aparelhoId: id }, 50),
    carregarConsertosCom(supabase, id),
    contextoAtual(),
  ])
  // OS de conserto: qualquer perfil, desde que a loja tenha o Serviço e não esteja em modo suporte.
  const podeAbrirOS = !!ctx?.loja?.modulos.includes('servico') && !ctx.emSuporte
  return { aparelho, movimentos, consertos, perfil, podeGravar, podeAbrirOS }
}

export async function carregarParaEntrada() {
  const { supabase, perfil, podeGravar } = await base()
  const [{ itens }, fornecedores, formas] = await Promise.all([
    carregarEstoqueCom(supabase, perfil),
    perfil === 'dono' ? carregarFornecedoresCom(supabase) : Promise.resolve([]),
    supabase.from('config_loja').select('formas_pagamento').maybeSingle(),
  ])
  return {
    itens: itens.filter((i) => i.ativo).map((i) => ({ id: i.id, nome: i.nome, tipo: i.tipo })),
    fornecedores: fornecedores.filter((f) => f.ativo),
    formas: ((formas.data?.formas_pagamento as string[] | undefined) ?? ['pix', 'dinheiro', 'debito', 'credito']),
    podeGravar,
  }
}
