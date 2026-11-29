import { chaveTexto } from '@/lib/listas/matriz'
import type { Dependencias } from '@/lib/os'
import { erroDoBanco, type Resultado } from '@/lib/resultado'

/**
 * Importação da planilha da POC (abas "Fornecedores" e "DePara"). O Dono seleciona as células na
 * planilha (com a linha de cabeçalho), copia e cola: chega texto separado por tabulação. As colunas
 * são achadas pelo nome, então a ordem não importa.
 */

const normal = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase()

/** Linhas da tabela colada, por nome de coluna (sem acento, minúsculo). */
export function lerTabela(texto: string): Record<string, string>[] {
  const linhas = texto
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+$/, ''))
    .filter((l) => l.trim())
  if (linhas.length < 2) return []
  const separador = linhas[0].includes('\t') ? '\t' : linhas[0].includes(';') ? ';' : ','
  const cabecalho = linhas[0].split(separador).map(normal)
  return linhas.slice(1).map((l) => {
    const celulas = l.split(separador)
    return Object.fromEntries(cabecalho.map((c, i) => [c, (celulas[i] ?? '').trim()]))
  })
}

export type FornecedorImportado = { nome: string; telefones: string[]; ativo: boolean }

/** Aba Fornecedores (Telefone, Nome, Ativo). Vários telefones do mesmo nome viram um fornecedor. */
export function lerFornecedores(texto: string): { fornecedores: FornecedorImportado[]; ignoradas: number; erro?: string } {
  const linhas = lerTabela(texto)
  if (!linhas.length) return { fornecedores: [], ignoradas: 0 }
  if (!('nome' in linhas[0]) || !('telefone' in linhas[0]))
    return { fornecedores: [], ignoradas: 0, erro: 'Copie a aba Fornecedores com a linha de cabeçalho (Telefone, Nome, Ativo).' }
  const porNome = new Map<string, FornecedorImportado>()
  let ignoradas = 0
  for (const l of linhas) {
    const nome = l.nome.trim()
    let tel = l.telefone.replace(/\D/g, '')
    if (tel.startsWith('55') && tel.length >= 12) tel = tel.slice(2)
    if (!nome || tel.length < 10 || tel.length > 11) {
      ignoradas++
      continue
    }
    const ativo = 'ativo' in l ? normal(l.ativo) === 'sim' : true
    const k = normal(nome)
    const f = porNome.get(k) ?? { nome, telefones: [], ativo: false }
    if (!f.telefones.includes(tel)) f.telefones.push(tel)
    f.ativo = f.ativo || ativo
    porNome.set(k, f)
  }
  return { fornecedores: [...porNome.values()], ignoradas }
}

export type RegraImportada = { texto: string; produto: string }

/** Aba DePara (Texto encontrado, Produto padronizado, Status). Só entram as regras confirmadas. */
export function lerDePara(texto: string): { regras: RegraImportada[]; pendentes: number; erro?: string } {
  const linhas = lerTabela(texto)
  if (!linhas.length) return { regras: [], pendentes: 0 }
  if (!('texto encontrado' in linhas[0]) || !('produto padronizado' in linhas[0]))
    return { regras: [], pendentes: 0, erro: 'Copie a aba DePara com a linha de cabeçalho (Texto encontrado, Produto padronizado, Status).' }
  const regras = new Map<string, RegraImportada>()
  let pendentes = 0
  for (const l of linhas) {
    const t = l['texto encontrado'].replace(/\s+/g, ' ').trim()
    const p = l['produto padronizado'].replace(/\s+/g, ' ').trim()
    if (!t || !p) continue
    if ('status' in l && normal(l.status) === 'pendente') {
      pendentes++
      continue
    }
    if (chaveTexto(t) === chaveTexto(p)) continue // regra que não muda nada
    regras.set(chaveTexto(t), { texto: t.slice(0, 200), produto: p.slice(0, 200) })
  }
  return { regras: [...regras.values()], pendentes }
}

export type ResultadoImportacao = Resultado & {
  fornecedoresNovos?: number
  fornecedoresAtualizados?: number
  regras?: number
  ignoradas?: number
  pendentes?: number
}

/** Grava o que foi lido: fornecedor com o mesmo nome ganha os telefones novos; regra com o mesmo texto é trocada. */
export async function importarPlanilhaCom(deps: Dependencias, textoFornecedores: string, textoDePara: string): Promise<ResultadoImportacao> {
  if (!textoFornecedores.trim() && !textoDePara.trim()) return { ok: false, erro: 'Cole ao menos uma das abas.' }
  const f = lerFornecedores(textoFornecedores)
  const d = lerDePara(textoDePara)
  if (f.erro) return { ok: false, erro: f.erro }
  if (d.erro) return { ok: false, erro: d.erro }
  const membro = await deps.membroDaSessao()
  if (!membro) return { ok: false, erro: 'Acesso negado' }
  if (membro.perfil !== 'dono') return { ok: false, erro: 'Só o Dono importa a planilha.' }

  let novos = 0
  let atualizados = 0
  if (f.fornecedores.length) {
    const { data: existentes, error } = await deps.supabase.from('fornecedores').select('id, nome, telefones')
    if (error) return erroDoBanco(error)
    const porNome = new Map(((existentes ?? []) as { id: string; nome: string; telefones: string[] }[]).map((e) => [normal(e.nome), e]))
    const inserir: Record<string, unknown>[] = []
    for (const forn of f.fornecedores) {
      const e = porNome.get(normal(forn.nome))
      if (!e) {
        inserir.push({ loja_id: membro.lojaId, nome: forn.nome.slice(0, 80), telefones: forn.telefones.slice(0, 5), ativo: forn.ativo })
        continue
      }
      const telefones = [...new Set([...(e.telefones ?? []), ...forn.telefones])].slice(0, 5)
      const { error: falha } = await deps.supabase.from('fornecedores').update({ telefones, ativo: forn.ativo }).eq('id', e.id)
      if (falha) return erroDoBanco(falha)
      atualizados++
    }
    if (inserir.length) {
      const { error: falha } = await deps.supabase.from('fornecedores').insert(inserir)
      if (falha) return erroDoBanco(falha)
      novos = inserir.length
    }
  }

  if (d.regras.length) {
    const { data: existentes, error } = await deps.supabase.from('depara').select('id, texto')
    if (error) return erroDoBanco(error)
    const porTexto = new Map(((existentes ?? []) as { id: string; texto: string }[]).map((r) => [chaveTexto(r.texto), r.id]))
    const inserir: Record<string, unknown>[] = []
    for (const r of d.regras) {
      const id = porTexto.get(chaveTexto(r.texto))
      if (id) {
        const { error: falha } = await deps.supabase.from('depara').update({ produto: r.produto }).eq('id', id)
        if (falha) return erroDoBanco(falha)
      } else inserir.push({ loja_id: membro.lojaId, texto: r.texto, produto: r.produto })
    }
    if (inserir.length) {
      const { error: falha } = await deps.supabase.from('depara').insert(inserir)
      if (falha) return erroDoBanco(falha)
    }
  }

  return { ok: true, fornecedoresNovos: novos, fornecedoresAtualizados: atualizados, regras: d.regras.length, ignoradas: f.ignoradas, pendentes: d.pendentes }
}
