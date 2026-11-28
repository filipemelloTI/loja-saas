import 'server-only'
import { perfilEfetivo } from '@/lib/guarda'
import { MENSAGEM_PADRAO } from '@/lib/mensagens'
import { exigirArea } from '@/lib/sessao'
import { criarClienteServidor } from '@/lib/supabase/servidor'
import { carregarVendaCom, carregarVendaveisCom, listarVendasCom } from '@/lib/vendas'

/** Leituras das telas de Vendas: confere a área e lê pelo cliente da sessão (a RLS isola a loja e o custo). */
async function base() {
  const ctx = await exigirArea('vendas')
  const perfil = perfilEfetivo(ctx) ?? 'atendente'
  return { supabase: await criarClienteServidor(), perfil, podeVender: perfil !== 'tecnico' && !ctx.emSuporte, ctx }
}

export async function listarVendas() {
  const { supabase, perfil, podeVender } = await base()
  return { vendas: await listarVendasCom(supabase, perfil), dono: perfil === 'dono', podeVender }
}

export async function carregarParaVender() {
  const { supabase, podeVender } = await base()
  const [vendaveis, { data: cfg }] = await Promise.all([
    carregarVendaveisCom(supabase),
    supabase.from('config_loja').select('formas_pagamento').maybeSingle(),
  ])
  return {
    vendaveis,
    formas: (cfg?.formas_pagamento as string[] | undefined) ?? ['pix', 'dinheiro', 'debito', 'credito'],
    podeVender,
  }
}

export async function carregarVenda(id: string) {
  const { supabase, perfil, ctx } = await base()
  const venda = await carregarVendaCom(supabase, id, perfil)
  return { venda, dono: perfil === 'dono', loja: ctx.loja?.nome ?? '' }
}

/** Texto do aviso de venda concluída (o da loja, ou o padrão). */
export async function mensagemVenda(): Promise<string> {
  const { supabase } = await base()
  const { data } = await supabase.from('mensagens_padrao').select('texto').eq('evento', 'venda_concluida').maybeSingle()
  return (data?.texto as string | undefined) ?? MENSAGEM_PADRAO.venda_concluida
}

/** Dados da loja e condições de garantia para o recibo. */
export async function carregarParaRecibo() {
  const { supabase } = await base()
  const [{ data: cfg }, { data: cond }] = await Promise.all([
    supabase.from('config_loja').select('cnpj, endereco, telefone, texto_termos').maybeSingle(),
    supabase.from('condicoes_garantia').select('texto').order('ordem'),
  ])
  return {
    cnpj: (cfg?.cnpj as string | null) ?? null,
    endereco: (cfg?.endereco as string | null) ?? null,
    telefone: (cfg?.telefone as string | null) ?? null,
    textoTermos: (cfg?.texto_termos as string | null) ?? null,
    condicoes: ((cond ?? []) as { texto: string }[]).map((c) => c.texto),
  }
}
