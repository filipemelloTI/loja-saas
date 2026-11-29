import { describe, expect, it } from 'vitest'
import { lerCompra, linkCompra } from '@/lib/listas/comprar'

const F = '3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b'

describe('comprar deste fornecedor', () => {
  it('ida e volta pela URL: iPhone vira aparelho, Lacrado vira novo', () => {
    const link = linkCompra({ fornecedorId: F, produto: 'iPhone 15 Pro 128GB', cor: 'PRETO', preco: 8600, condicao: 'Lacrado', categoria: 'iphone' })
    const busca = Object.fromEntries(new URL(link, 'http://x').searchParams)
    expect(link.startsWith('/estoque/entrada?')).toBe(true)
    expect(lerCompra(busca)).toEqual({
      fornecedorId: F,
      tipo: 'aparelho',
      marca: 'Apple',
      modelo: 'iPhone 15 Pro 128GB',
      cor: 'PRETO',
      condicao: 'novo',
      custo: 8600,
    })
  })

  it('outros produtos viram item; seminovo continua seminovo', () => {
    expect(lerCompra({ fornecedor: F, produto: 'AirPods Pro 2', cor: '', preco: '1500', categoria: 'outro' })).toEqual({
      fornecedorId: F,
      tipo: 'item',
      nome: 'AirPods Pro 2',
      custo: 1500,
    })
    expect(lerCompra({ fornecedor: F, produto: 'iPhone 13', preco: '2300', condicao: 'Seminovo', categoria: 'iphone' })).toMatchObject({ condicao: 'seminovo' })
  })

  it('URL estranha não preenche nada', () => {
    expect(lerCompra({})).toBeNull()
    expect(lerCompra({ fornecedor: 'x', produto: 'a', preco: '10' })).toBeNull()
    expect(lerCompra({ fornecedor: F, produto: 'a', preco: '-1' })).toBeNull()
  })
})
