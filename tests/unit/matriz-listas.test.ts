import { describe, expect, it } from 'vitest'
import { chaveTexto, montarMatriz, textosSemDePara, type ItemMatriz } from '@/lib/listas/matriz'

const item = (p: Partial<ItemMatriz>): ItemMatriz => ({
  fornecedorId: 'F1',
  fornecedor: 'TM',
  recebidaEm: '2026-11-28T12:00:00Z',
  modeloTexto: '17 PM 256',
  cor: 'PRETO',
  condicao: 'Lacrado',
  regiao: 'Americano',
  bateria: null,
  preco: 9000,
  categoria: 'iphone',
  ...p,
})

describe('matriz', () => {
  it('DePara junta apelidos no mesmo produto e ordena por preço com Melhor/Pior', () => {
    const depara = new Map([
      [chaveTexto('17 PM 256'), 'iPhone 17 Pro Max 256GB'],
      [chaveTexto('IPHONE 17 PRO MAX 256GB'), 'iPhone 17 Pro Max 256GB'],
    ])
    const [g] = montarMatriz(
      [
        item({ preco: 9000 }),
        item({ fornecedorId: 'F2', fornecedor: 'RED', modeloTexto: ' iphone 17 pro max 256gb ', preco: 8700 }),
        item({ fornecedorId: 'F3', fornecedor: 'Zé', preco: 9300 }),
      ],
      [],
      depara,
    )
    expect(g.produto).toBe('iPhone 17 Pro Max 256GB')
    expect(g.linhas.map((l) => [l.posicao, l.fornecedor, l.preco, l.dif1, l.difPct, l.situacao])).toEqual([
      [1, 'RED', 8700, null, null, 'Melhor'],
      [2, 'TM', 9000, 300, 3.4, null],
      [3, 'Zé', 9300, 600, 6.9, 'Pior'],
    ])
  })

  it('sem diferença de preço não marca Melhor nem Pior; cores diferentes ficam separadas', () => {
    const [g] = montarMatriz([item({ cor: 'PRETO' }), item({ cor: 'AZUL' })], [], new Map())
    expect(g.linhas.map((l) => [l.cor, l.situacao])).toEqual([
      ['AZUL', null],
      ['PRETO', null],
    ])
  })

  it('variação compara com a lista anterior do mesmo fornecedor, mesmo item', () => {
    const [g] = montarMatriz([item({ preco: 9000 }), item({ cor: 'AZUL', preco: 9100 })], [item({ preco: 9200 })], new Map())
    expect(g.linhas.find((l) => l.cor === 'PRETO')?.variacao).toBe(-200)
    expect(g.linhas.find((l) => l.cor === 'AZUL')?.variacao).toBeNull()
  })

  it('corrigir o DePara muda a matriz na hora (sem reprocessar)', () => {
    const itens = [item({ modeloTexto: '15PM' }), item({ fornecedorId: 'F2', fornecedor: 'RED', modeloTexto: 'IPHONE 15 PRO MAX' })]
    expect(montarMatriz(itens, [], new Map())).toHaveLength(2)
    expect(montarMatriz(itens, [], new Map([[chaveTexto('15PM'), 'IPHONE 15 PRO MAX']]))).toHaveLength(1)
  })

  it('textos sem DePara, com contagem', () => {
    expect(textosSemDePara([item({}), item({ modeloTexto: '17 pm 256' }), item({ modeloTexto: 'X' })], new Map([[chaveTexto('X'), 'Y']]))).toEqual([
      { texto: '17 PM 256', linhas: 2 },
    ])
  })
})
