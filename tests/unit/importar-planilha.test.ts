import { describe, expect, it } from 'vitest'
import { lerDePara, lerFornecedores, lerTabela } from '@/lib/listas/importar'

describe('tabela colada da planilha', () => {
  it('acha as colunas pelo nome, sem acento e em qualquer ordem', () => {
    expect(lerTabela('Nome\tTelefone\nTM\t5511988887777')).toEqual([{ nome: 'TM', telefone: '5511988887777' }])
    expect(lerTabela('Produto padronizado;Texto encontrado\niPhone 15;15 PM')).toEqual([{ 'produto padronizado': 'iPhone 15', 'texto encontrado': '15 PM' }])
    expect(lerTabela('só cabeçalho')).toEqual([])
  })
})

describe('aba Fornecedores', () => {
  it('junta telefones do mesmo nome, tira o 55 e respeita Ativo', () => {
    const r = lerFornecedores(
      ['Telefone\tNome\tAtivo', '5511988887777\tTM\tSim', '(11) 97777-6666\tTM\tSim', '5521955554444\tRED Cell\tNão', '123\tQuebrado\tSim'].join('\n'),
    )
    expect(r.fornecedores).toEqual([
      { nome: 'TM', telefones: ['11988887777', '11977776666'], ativo: true },
      { nome: 'RED Cell', telefones: ['21955554444'], ativo: false },
    ])
    expect(r.ignoradas).toBe(1)
  })

  it('sem cabeçalho certo, avisa', () => {
    expect(lerFornecedores('a\tb\nc\td').erro).toMatch(/cabeçalho/)
  })
})

describe('aba DePara', () => {
  it('só regras confirmadas; ignora as que não mudam nada', () => {
    const r = lerDePara(
      [
        'Texto encontrado\tProduto padronizado\tStatus',
        '17 PM 256\tiPhone 17 Pro Max 256GB\tConfirmado',
        'IPHONE 15\tiPhone 15\tPendente',
        'IPHONE 16\tIPHONE 16\tConfirmado',
        '15PM\tiPhone 15 Pro Max\t',
      ].join('\n'),
    )
    expect(r.regras).toEqual([
      { texto: '17 PM 256', produto: 'iPhone 17 Pro Max 256GB' },
      { texto: '15PM', produto: 'iPhone 15 Pro Max' },
    ])
    expect(r.pendentes).toBe(1)
  })
})
