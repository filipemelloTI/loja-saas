/**
 * "Comprar deste fornecedor" (spec §9.2 e §11): da linha da matriz para a entrada de estoque já
 * preenchida com fornecedor, produto, cor e preço. Os dados viajam na URL (nada de custo da loja:
 * é o preço que o próprio fornecedor mandou).
 */

export type Compra = {
  fornecedorId: string
  produto: string
  cor: string
  preco: number
  condicao: string
  categoria: 'iphone' | 'outro'
}

export function linkCompra(c: Compra): string {
  const p = new URLSearchParams({
    fornecedor: c.fornecedorId,
    produto: c.produto,
    cor: c.cor,
    preco: String(c.preco),
    condicao: c.condicao,
    categoria: c.categoria,
  })
  return `/estoque/entrada?${p}`
}

export type CompraInicial =
  | { fornecedorId: string; tipo: 'aparelho'; marca: string; modelo: string; cor: string; condicao: 'novo' | 'seminovo'; custo: number }
  | { fornecedorId: string; tipo: 'item'; nome: string; custo: number }

const um = (v: string | string[] | undefined) => ((Array.isArray(v) ? v[0] : v) ?? '').trim()

/** Lê o que veio da matriz. Qualquer coisa estranha na URL vira "sem pré-preenchimento". */
export function lerCompra(busca: Record<string, string | string[] | undefined>): CompraInicial | null {
  const fornecedorId = um(busca.fornecedor)
  const produto = um(busca.produto).slice(0, 100)
  const preco = Number(um(busca.preco))
  if (!/^[0-9a-f-]{36}$/i.test(fornecedorId) || !produto || !(preco > 0) || preco > 1_000_000) return null
  const cor = um(busca.cor).slice(0, 40)
  if (um(busca.categoria) === 'iphone') {
    const modelo = produto.replace(/^apple\s+/i, '')
    return {
      fornecedorId,
      tipo: 'aparelho',
      marca: 'Apple',
      modelo,
      cor,
      condicao: um(busca.condicao) === 'Lacrado' ? 'novo' : 'seminovo',
      custo: preco,
    }
  }
  return { fornecedorId, tipo: 'item', nome: [produto, cor].filter(Boolean).join(' ').slice(0, 100), custo: preco }
}
