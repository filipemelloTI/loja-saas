import 'server-only'
import {
  carregarResumoCom,
  despesasDoPeriodoCom,
  lucroDasVendasCom,
  lucroPorOSCom,
  lucroPorServicoCom,
  periodoDoMes,
} from '@/lib/financeiro'
import { perfilEfetivo } from '@/lib/guarda'
import { exigirArea } from '@/lib/sessao'
import { criarClienteServidor } from '@/lib/supabase/servidor'

/** Leituras do Financeiro (só o Dono tem a área; o banco também confere). */
async function base(mes: string | undefined) {
  const ctx = await exigirArea('financeiro')
  return {
    supabase: await criarClienteServidor(),
    periodo: periodoDoMes(mes),
    podeGravar: perfilEfetivo(ctx) === 'dono' && !ctx.emSuporte,
  }
}

export async function carregarPainel(mes: string | undefined) {
  const { supabase, periodo } = await base(mes)
  const [resumo, os, vendas] = await Promise.all([
    carregarResumoCom(supabase, periodo),
    lucroPorOSCom(supabase, periodo),
    lucroDasVendasCom(supabase, periodo),
  ])
  const servicos = await lucroPorServicoCom(supabase, os)
  return { periodo, resumo, os, servicos, ...vendas }
}

export async function carregarDespesas(mes: string | undefined) {
  const { supabase, periodo, podeGravar } = await base(mes)
  return { periodo, despesas: await despesasDoPeriodoCom(supabase, periodo), podeGravar }
}

export async function carregarComissoes(mes: string | undefined) {
  const { supabase, periodo, podeGravar } = await base(mes)
  const [resumo, { data: pagamentos }] = await Promise.all([
    carregarResumoCom(supabase, periodo),
    supabase
      .from('comissao_pagamentos')
      .select('id, data, valor, observacao, membros(nome)')
      .gte('data', periodo.inicio)
      .lte('data', periodo.fim)
      .order('data', { ascending: false }),
  ])
  return {
    periodo,
    tecnicos: resumo?.porTecnico ?? [],
    pagamentos: ((pagamentos ?? []) as Record<string, unknown>[]).map((p) => ({
      id: p.id as string,
      data: p.data as string,
      valor: Number(p.valor),
      observacao: (p.observacao as string) ?? null,
      nome: (p.membros as { nome: string } | null)?.nome ?? '—',
    })),
    podeGravar,
  }
}
