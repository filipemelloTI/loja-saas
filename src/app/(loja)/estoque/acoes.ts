'use server'

import { refresh } from 'next/cache'
import {
  abrirOSAparelhoCom,
  registrarEntradaCom,
  registrarSaidaCom,
  salvarAparelhoCom,
  salvarFornecedorCom,
  salvarItemCom,
  type DadosAparelho,
  type DadosEntrada,
  type DadosFornecedor,
  type DadosItem,
  type DadosSaida,
} from '@/lib/estoque-acoes'
import type { Dependencias } from '@/lib/os'
import { exigirArea } from '@/lib/sessao'
import { criarClienteServidor } from '@/lib/supabase/servidor'
import type { Perfil } from '@/lib/tipos'

/** Módulo liberado + membro ativo e perfil conferidos pela sessão no servidor (mesmo padrão do Serviço). */
async function dependencias(): Promise<Dependencias> {
  await exigirArea('estoque')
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

export async function salvarItem(id: string | null, dados: DadosItem) {
  const r = await salvarItemCom(await dependencias(), id, dados)
  if (r.ok) refresh()
  return r
}

export async function salvarAparelho(id: string, dados: DadosAparelho) {
  const r = await salvarAparelhoCom(await dependencias(), id, dados)
  if (r.ok) refresh()
  return r
}

export async function registrarEntrada(dados: DadosEntrada) {
  const r = await registrarEntradaCom(await dependencias(), dados)
  if (r.ok) refresh()
  return r
}

export async function registrarSaida(alvo: { itemId?: string; aparelhoId?: string }, dados: DadosSaida) {
  const r = await registrarSaidaCom(await dependencias(), alvo, dados)
  if (r.ok) refresh()
  return r
}

export async function abrirOSAparelho(aparelhoId: string, defeito: string) {
  const r = await abrirOSAparelhoCom(await dependencias(), aparelhoId, defeito)
  if (r.ok) refresh()
  return r
}

export async function salvarFornecedor(id: string | null, dados: DadosFornecedor) {
  const r = await salvarFornecedorCom(await dependencias(), id, dados)
  if (r.ok) refresh()
  return r
}
