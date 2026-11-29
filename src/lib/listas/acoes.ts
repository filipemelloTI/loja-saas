import { lerLista } from '@/lib/listas/parser'
import { chaveTexto } from '@/lib/listas/matriz'
import type { Dependencias } from '@/lib/os'
import { erroDoBanco, type Resultado } from '@/lib/resultado'

/** Gravações do módulo Fornecedores. Só o Dono (a RLS e as funções do banco garantem; aqui se evita a ida). */

export const SO_DONO_FORNECEDORES = 'Só o Dono mexe nas listas de fornecedores.'
const LIMITE_TEXTO = 50_000

async function dono(deps: Dependencias) {
  const membro = await deps.membroDaSessao()
  if (!membro) return { erro: { ok: false, erro: 'Acesso negado' } as const }
  if (membro.perfil !== 'dono') return { erro: { ok: false, erro: SO_DONO_FORNECEDORES } as const }
  return { membro }
}

export type ResultadoLeitura = Resultado & { id?: string; itens?: number; erros?: number }

/** Lê a lista colada e grava (a anterior do fornecedor deixa de valer). */
export async function registrarListaCom(deps: Dependencias, fornecedorId: string, texto: string): Promise<ResultadoLeitura> {
  if (!fornecedorId) return { ok: false, erro: 'Escolha o fornecedor.' }
  if (!texto.trim()) return { ok: false, erro: 'Cole o texto da lista.' }
  if (texto.length > LIMITE_TEXTO) return { ok: false, erro: 'Lista grande demais. Cole uma mensagem por vez.' }
  const d = await dono(deps)
  if (d.erro) return d.erro

  const { itens, erros } = lerLista(texto)
  const { data, error } = await deps.supabase.rpc('registrar_lista', {
    p_fornecedor: fornecedorId,
    p_texto: texto,
    p_itens: itens.map((i) => ({
      modelo_texto: i.modeloTexto,
      cor: i.cor,
      preco: i.preco,
      regiao: i.regiao,
      condicao: i.condicao,
      bateria: i.bateria,
      categoria: i.categoria,
      texto_original: i.textoOriginal.slice(0, 2000),
    })),
    p_erros: erros,
  })
  if (error) return erroDoBanco(error)
  return { ok: true, id: data as string, itens: itens.length, erros: erros.length }
}

/** Cria ou troca a regra de DePara de um texto. */
export async function salvarDeParaCom(deps: Dependencias, texto: string, produto: string): Promise<Resultado> {
  const t = texto.trim().replace(/\s+/g, ' ')
  const p = produto.trim().replace(/\s+/g, ' ')
  if (!t || !p) return { ok: false, erro: 'Informe o texto e o produto padronizado.' }
  if (t.length > 200 || p.length > 200) return { ok: false, erro: 'Máximo de 200 caracteres.' }
  const d = await dono(deps)
  if (d.erro) return d.erro

  const { data: existentes, error: falha } = await deps.supabase.from('depara').select('id, texto')
  if (falha) return erroDoBanco(falha)
  const igual = ((existentes ?? []) as { id: string; texto: string }[]).find((r) => chaveTexto(r.texto) === chaveTexto(t))
  const { error } = igual
    ? await deps.supabase.from('depara').update({ produto: p }).eq('id', igual.id)
    : await deps.supabase.from('depara').insert({ loja_id: d.membro.lojaId, texto: t, produto: p })
  return error ? erroDoBanco(error) : { ok: true }
}

export async function removerDeParaCom(deps: Dependencias, id: string): Promise<Resultado> {
  if (!id) return { ok: false, erro: 'Dados inválidos' }
  const d = await dono(deps)
  if (d.erro) return d.erro
  const { error } = await deps.supabase.from('depara').delete().eq('id', id).eq('loja_id', d.membro.lojaId)
  return error ? erroDoBanco(error) : { ok: true }
}

/** Marca um erro de leitura como resolvido (o texto continua guardado na lista). */
export async function resolverErroCom(deps: Dependencias, id: string): Promise<Resultado> {
  if (!id) return { ok: false, erro: 'Dados inválidos' }
  const d = await dono(deps)
  if (d.erro) return d.erro
  const { error } = await deps.supabase.from('lista_erros').update({ resolvido: true }).eq('id', id).eq('loja_id', d.membro.lojaId)
  return error ? erroDoBanco(error) : { ok: true }
}
