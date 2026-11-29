'use server'

import { refresh } from 'next/cache'
import { pagarComissaoCom, removerDespesaCom, salvarDespesaCom } from '@/lib/financeiro'
import type { Dependencias } from '@/lib/os'
import { exigirArea } from '@/lib/sessao'
import { criarClienteServidor } from '@/lib/supabase/servidor'
import type { Perfil } from '@/lib/tipos'

async function dependencias(): Promise<Dependencias> {
  await exigirArea('financeiro')
  const supabase = await criarClienteServidor()
  return {
    membroDaSessao: async () => {
      const { data: auth } = await supabase.auth.getUser()
      if (!auth.user) return null
      const { data } = await supabase
        .from('membros')
        .select('loja_id, perfil')
        .eq('user_id', auth.user.id)
        .eq('ativo', true)
        .maybeSingle()
      return data ? { lojaId: data.loja_id as string, perfil: data.perfil as Perfil } : null
    },
    supabase,
  }
}

export async function salvarDespesa(dados: { data: string; descricao: string; categoria: string; valor: number }) {
  const r = await salvarDespesaCom(await dependencias(), dados)
  if (r.ok) refresh()
  return r
}

export async function removerDespesa(id: string) {
  const r = await removerDespesaCom(await dependencias(), id)
  if (r.ok) refresh()
  return r
}

export async function pagarComissao(dados: { membroId: string; valor: number; data: string; observacao?: string }) {
  const r = await pagarComissaoCom(await dependencias(), dados)
  if (r.ok) refresh()
  return r
}
