'use server'

import { refresh } from 'next/cache'
import type { Dependencias } from '@/lib/os'
import { exigirArea } from '@/lib/sessao'
import { criarClienteServidor } from '@/lib/supabase/servidor'
import type { Perfil } from '@/lib/tipos'
import { cancelarVendaCom, registrarVendaCom, type DadosVenda } from '@/lib/vendas-acoes'

/** Módulo liberado + membro ativo e perfil conferidos pela sessão no servidor (mesmo padrão do Serviço). */
async function dependencias(): Promise<Dependencias> {
  await exigirArea('vendas')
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

export async function registrarVenda(dados: DadosVenda) {
  const r = await registrarVendaCom(await dependencias(), dados)
  if (r.ok) refresh()
  return r
}

export async function cancelarVenda(vendaId: string, motivo: string) {
  const r = await cancelarVendaCom(await dependencias(), vendaId, motivo)
  if (r.ok) refresh()
  return r
}
