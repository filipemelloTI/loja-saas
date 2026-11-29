import { describe, expect, it } from 'vitest'
import { montarAvisos, type Contagens } from '@/lib/avisos'

const zero: Contagens = {
  prontos: 0,
  orcamentosSemResposta: 0,
  diasOrcamento: 3,
  garantiasVencendo: 0,
  osComCustoPendente: [],
  itensRepor: 0,
  aparelhosParados: 0,
}

describe('avisos da tela inicial', () => {
  it('nada a avisar, lista vazia', () => {
    expect(montarAvisos(zero)).toEqual([])
  })

  it('um de cada, no singular, com o link certo', () => {
    const avisos = montarAvisos({
      prontos: 1,
      orcamentosSemResposta: 1,
      diasOrcamento: 1,
      garantiasVencendo: 1,
      osComCustoPendente: [{ id: 'OS9', numero: 9 }],
      itensRepor: 1,
      aparelhosParados: 1,
    })
    expect(avisos.map((a) => [a.chave, a.texto, a.href])).toEqual([
      ['prontos', '1 aparelho pronto esperando retirada.', '/servico?estado=pronto'],
      ['orcamentos', '1 orçamento sem resposta há mais de 1 dia.', '/servico?estado=orcamento_enviado'],
      ['garantias', '1 garantia vence nos próximos 15 dias.', '/servico/garantias'],
      ['custo', 'A OS nº 9 tem peça sem custo: a entrega fica travada.', '/servico/OS9'],
      ['repor', '1 item chegou ao estoque mínimo.', '/estoque'],
      ['parados', '1 aparelho está à venda há mais de 30 dias.', '/estoque?aba=aparelhos'],
    ])
  })

  it('plural e lista curta de OS com custo pendente', () => {
    const avisos = montarAvisos({
      ...zero,
      prontos: 3,
      orcamentosSemResposta: 2,
      osComCustoPendente: [1, 2, 3, 4, 5, 6].map((n) => ({ id: `O${n}`, numero: n })),
    })
    expect(avisos[0].texto).toBe('3 aparelhos prontos esperando retirada.')
    expect(avisos[1].texto).toBe('2 orçamentos sem resposta há mais de 3 dias.')
    expect(avisos[2]).toMatchObject({ tom: 'perigo', href: '/servico', texto: '6 OS têm peça sem custo (nº 1, 2, 3, 4, 5…): a entrega fica travada.' })
  })
})
