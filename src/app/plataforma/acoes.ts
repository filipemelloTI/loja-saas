'use server'

import { refresh } from 'next/cache'
import { origemDoSite } from '@/lib/origem'
import { criarClienteAdmin } from '@/lib/supabase/admin'
import { criarClienteServidor } from '@/lib/supabase/servidor'
import {
  atualizarLojaCom,
  criarLojaCom,
  novoLinkDonoCom,
  salvarPlanoCom,
  type DadosLoja,
  type DadosPlano,
  type Dependencias,
} from '@/lib/plataforma'

/**
 * Admin conferido no servidor pela sessão (nunca por flag vinda do cliente);
 * gravações com a service role, que passa mesmo com suporte aberto na loja.
 */
function dependencias(): Dependencias {
  return {
    souAdmin: async () => {
      const supabase = await criarClienteServidor()
      const { data, error } = await supabase.rpc('sou_admin_plataforma')
      return !error && data === true
    },
    admin: criarClienteAdmin(),
    origem: origemDoSite,
    lojaEmSuporte: async () => {
      const supabase = await criarClienteServidor()
      const { data } = await supabase.rpc('loja_em_suporte')
      return (data as string | null) ?? null
    },
  }
}

export async function criarLoja(form: FormData) {
  const r = await criarLojaCom(dependencias(), form)
  if (r.ok) refresh()
  return r
}

export async function atualizarLoja(id: string, dados: DadosLoja) {
  const r = await atualizarLojaCom(dependencias(), id, dados)
  if (r.ok) refresh()
  return r
}

export async function salvarPlano(dados: DadosPlano) {
  const r = await salvarPlanoCom(dependencias(), dados)
  if (r.ok) refresh()
  return r
}

export async function novoLinkDono(lojaId: string) {
  return novoLinkDonoCom(dependencias(), lojaId)
}

/** Número da Datafy (phone_number_id) que identifica a loja no webhook de listas. Vazio desliga. */
export async function salvarNumeroDatafy(lojaId: string, phoneNumberId: string): Promise<{ ok: true } | { ok: false; erro: string }> {
  const deps = dependencias()
  if (!(await deps.souAdmin())) return { ok: false, erro: 'Acesso negado' }
  const valor = phoneNumberId.trim()
  if (valor && !/^[A-Za-z0-9_-]{3,64}$/.test(valor)) return { ok: false, erro: 'Use só letras, números, - e _ (o ID que a Datafy mostra).' }
  const { error } = await deps.admin.from('lojas').update({ datafy_phone_number_id: valor || null }).eq('id', lojaId)
  if (error) return { ok: false, erro: error.code === '23505' ? 'Este número já está em outra loja.' : 'Não foi possível salvar. Tente de novo.' }
  refresh()
  return { ok: true }
}
