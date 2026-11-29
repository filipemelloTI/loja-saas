import { describe, expect, it } from 'vitest'
import { FORA_DO_CATALOGO, juntarGarantias, lucroPorServico, type LucroOS } from '@/lib/financeiro'

const os = (p: Partial<LucroOS>): LucroOS => ({
  id: 'O1',
  numero: 1,
  aparelho: 'iPhone 12',
  total: 650,
  custo: 280,
  comissao: 111,
  lucro: 259,
  data: '2026-11-10T13:00:00Z',
  garantiaDe: null,
  garantias: [],
  ...p,
})

describe('OS de garantia no relatório', () => {
  it('soma o custo da garantia na OS original do mesmo mês', () => {
    const r = juntarGarantias([
      os({}),
      os({ id: 'G1', numero: 7, total: 0, custo: 120, comissao: 0, lucro: -120, garantiaDe: { id: 'O1', numero: 1 } }),
    ])
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ numero: 1, custo: 400, lucro: 139, garantias: [7] })
  })

  it('original de outro mês: a garantia fica sozinha, marcada', () => {
    const r = juntarGarantias([os({ id: 'G1', numero: 7, lucro: -120, garantiaDe: { id: 'X', numero: 3 } })])
    expect(r).toEqual([expect.objectContaining({ numero: 7, garantiaDe: { id: 'X', numero: 3 }, garantias: [] })])
  })
})

describe('lucro por serviço', () => {
  it('divide o lucro da OS pelo valor de cada item; avulso vai para "Fora do catálogo"', () => {
    const r = lucroPorServico([
      { lucro: 300, itens: [{ servico: 'Troca de tela', valor: 200 }, { servico: null, valor: 100 }] },
      { lucro: 100, itens: [{ servico: 'Troca de tela', valor: 250 }] },
      { lucro: -50, itens: [] },
    ])
    expect(r).toEqual([
      { servico: 'Troca de tela', vezes: 2, receita: 450, lucro: 300 },
      { servico: FORA_DO_CATALOGO, vezes: 1, receita: 100, lucro: 100 },
    ])
  })
})
