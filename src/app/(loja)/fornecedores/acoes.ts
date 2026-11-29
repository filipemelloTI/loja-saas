'use server'

import { refresh } from 'next/cache'
import { salvarFornecedorCom, type DadosFornecedor } from '@/lib/estoque-acoes'
import { registrarListaCom, removerDeParaCom, resolverErroCom, salvarDeParaCom } from '@/lib/listas/acoes'
import { importarPlanilhaCom } from '@/lib/listas/importar'
import type { Dependencias } from '@/lib/os'
import { exigirArea } from '@/lib/sessao'
import { criarClienteServidor } from '@/lib/supabase/servidor'
import type { Perfil } from '@/lib/tipos'

/** Módulo liberado + membro ativo e perfil conferidos pela sessão no servidor (mesmo padrão dos outros módulos). */
async function dependencias(): Promise<Dependencias> {
  await exigirArea('fornecedores')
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

export async function registrarLista(fornecedorId: string, texto: string) {
  const r = await registrarListaCom(await dependencias(), fornecedorId, texto)
  if (r.ok) refresh()
  return r
}

export async function salvarDePara(texto: string, produto: string) {
  const r = await salvarDeParaCom(await dependencias(), texto, produto)
  if (r.ok) refresh()
  return r
}

export async function removerDePara(id: string) {
  const r = await removerDeParaCom(await dependencias(), id)
  if (r.ok) refresh()
  return r
}

export async function resolverErro(id: string) {
  const r = await resolverErroCom(await dependencias(), id)
  if (r.ok) refresh()
  return r
}

export async function importarPlanilha(textoFornecedores: string, textoDePara: string) {
  const r = await importarPlanilhaCom(await dependencias(), textoFornecedores, textoDePara)
  if (r.ok) refresh()
  return r
}

export async function salvarFornecedor(id: string | null, dados: DadosFornecedor) {
  const r = await salvarFornecedorCom(await dependencias(), id, dados)
  if (r.ok) refresh()
  return r
}
