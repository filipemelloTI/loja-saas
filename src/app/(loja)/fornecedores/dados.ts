import 'server-only'
import { carregarFornecedoresCom } from '@/lib/estoque'
import { perfilEfetivo } from '@/lib/guarda'
import { carregarDeParaCom, carregarMatrizCom, listarErrosCom, listarListasCom } from '@/lib/listas/leitura'
import { exigirArea } from '@/lib/sessao'
import { criarClienteServidor } from '@/lib/supabase/servidor'

/** Leituras das telas de Fornecedores (só o Dono tem a área; a RLS também só devolve para ele). */
async function base() {
  const ctx = await exigirArea('fornecedores')
  return { supabase: await criarClienteServidor(), podeGravar: perfilEfetivo(ctx) === 'dono' && !ctx.emSuporte }
}

export async function carregarMatriz() {
  const { supabase } = await base()
  return carregarMatrizCom(supabase)
}

export async function carregarParaNovaLista() {
  const { supabase, podeGravar } = await base()
  return { fornecedores: (await carregarFornecedoresCom(supabase)).filter((f) => f.ativo), podeGravar }
}

export async function carregarListasEErros() {
  const { supabase, podeGravar } = await base()
  const [listas, erros] = await Promise.all([listarListasCom(supabase), listarErrosCom(supabase)])
  return { listas, erros, podeGravar }
}

export async function carregarDePara() {
  const { supabase, podeGravar } = await base()
  return { ...(await carregarDeParaCom(supabase)), podeGravar }
}

export async function carregarCadastro() {
  const { supabase, podeGravar } = await base()
  return { fornecedores: await carregarFornecedoresCom(supabase), podeGravar }
}
