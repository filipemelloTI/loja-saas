/**
 * Matriz de preços (spec §11), portada da POC (`docs/codigo-montar-matriz-v2.js`):
 * por produto, ranking dos fornecedores pelo preço da lista ativa de cada um, com diferença para o
 * 1º, variação contra a lista anterior do mesmo fornecedor e Melhor/Pior só quando há diferença.
 * O DePara é aplicado aqui, na leitura: corrigir uma regra corrige a matriz na hora.
 */

export type ItemMatriz = {
  fornecedorId: string
  fornecedor: string
  recebidaEm: string
  modeloTexto: string
  cor: string
  condicao: string
  regiao: string
  bateria: number | null
  preco: number
  categoria: 'iphone' | 'outro'
}

export type LinhaMatriz = {
  posicao: number
  fornecedorId: string
  fornecedor: string
  cor: string
  condicao: string
  regiao: string
  bateria: number | null
  preco: number
  /** Diferença para o 1º em R$ (null no próprio 1º). */
  dif1: number | null
  /** Diferença para o 1º em % (null no próprio 1º). */
  difPct: number | null
  recebidaEm: string
  /** Variação contra a lista anterior do mesmo fornecedor (null sem anterior ou sem o mesmo item). */
  variacao: number | null
  situacao: 'Melhor' | 'Pior' | null
}

export type GrupoMatriz = { produto: string; categoria: 'iphone' | 'outro'; linhas: LinhaMatriz[] }

/** Chave do DePara: sem diferença de maiúsculas e espaços. */
export const chaveTexto = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()

export function aplicarDePara(modeloTexto: string, depara: Map<string, string>): string {
  return depara.get(chaveTexto(modeloTexto)) ?? modeloTexto.trim()
}

const chaveItem = (i: { fornecedorId: string; cor: string; condicao: string; regiao: string }, produto: string) =>
  [i.fornecedorId, produto, i.cor, i.condicao, i.regiao].join('|')

export function montarMatriz(atuais: ItemMatriz[], anteriores: ItemMatriz[], depara: Map<string, string>): GrupoMatriz[] {
  const precoAnterior = new Map<string, number>()
  for (const a of anteriores) {
    const k = chaveItem(a, aplicarDePara(a.modeloTexto, depara))
    // Se a lista anterior tinha o mesmo item duas vezes, vale o menor preço.
    precoAnterior.set(k, Math.min(precoAnterior.get(k) ?? Infinity, a.preco))
  }

  const porProduto = new Map<string, { categoria: 'iphone' | 'outro'; itens: (ItemMatriz & { produto: string })[] }>()
  for (const i of atuais) {
    const produto = aplicarDePara(i.modeloTexto, depara)
    const g = porProduto.get(produto) ?? { categoria: i.categoria, itens: [] }
    g.itens.push({ ...i, produto })
    porProduto.set(produto, g)
  }

  const grupos: GrupoMatriz[] = []
  for (const [produto, { categoria, itens }] of porProduto) {
    const ordenados = [...itens].sort(
      (a, b) => a.preco - b.preco || a.fornecedor.localeCompare(b.fornecedor) || a.cor.localeCompare(b.cor),
    )
    const vistos = new Set<string>()
    const unicos = ordenados.filter((o) => {
      const k = `${chaveItem(o, produto)}|${o.preco}`
      if (vistos.has(k)) return false
      vistos.add(k)
      return true
    })
    const melhor = unicos[0].preco
    const temDiferenca = unicos.length > 1 && unicos[0].preco !== unicos[unicos.length - 1].preco
    grupos.push({
      produto,
      categoria,
      linhas: unicos.map((o, n) => {
        const anterior = precoAnterior.get(chaveItem(o, produto))
        return {
          posicao: n + 1,
          fornecedorId: o.fornecedorId,
          fornecedor: o.fornecedor,
          cor: o.cor,
          condicao: o.condicao,
          regiao: o.regiao,
          bateria: o.bateria,
          preco: o.preco,
          dif1: n === 0 ? null : Math.round((o.preco - melhor) * 100) / 100,
          difPct: n === 0 || melhor === 0 ? null : Math.round(((o.preco - melhor) / melhor) * 1000) / 10,
          recebidaEm: o.recebidaEm,
          variacao: anterior === undefined ? null : Math.round((o.preco - anterior) * 100) / 100,
          situacao: !temDiferenca ? null : n === 0 ? 'Melhor' : n === unicos.length - 1 ? 'Pior' : null,
        }
      }),
    })
  }
  return grupos.sort((a, b) => a.produto.localeCompare(b.produto, 'pt-BR', { numeric: true }))
}

/** Textos de modelo das listas ativas que ainda não têm DePara, com quantas linhas usam cada um. */
export function textosSemDePara(atuais: Pick<ItemMatriz, 'modeloTexto'>[], depara: Map<string, string>): { texto: string; linhas: number }[] {
  const contagem = new Map<string, { texto: string; linhas: number }>()
  for (const i of atuais) {
    const k = chaveTexto(i.modeloTexto)
    if (depara.has(k)) continue
    const c = contagem.get(k) ?? { texto: i.modeloTexto.trim(), linhas: 0 }
    c.linhas++
    contagem.set(k, c)
  }
  return [...contagem.values()].sort((a, b) => a.texto.localeCompare(b.texto, 'pt-BR', { numeric: true }))
}
