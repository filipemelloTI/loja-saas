import { montarBancada } from '@/lib/bancada'
import type { ResumoOS } from '@/lib/os'

const HOJE = new Date('2026-11-27T15:00:00-03:00')
let n = 1
function os(p: Partial<ResumoOS>): ResumoOS {
  return {
    id: String(n),
    numero: n++,
    aparelhoTipo: 'celular',
    marca: 'Apple',
    modelo: 'iPhone 13',
    status: 'aberta',
    interna: false,
    clienteNome: 'Ana',
    previsaoEntrega: null,
    criadoEm: '2026-11-27T10:00:00-03:00',
    ...p,
  }
}

describe('montarBancada', () => {
  it('põe cada etapa na coluna certa e deixa entregue e devolvido de fora', () => {
    const cols = montarBancada(
      [
        os({ status: 'em_analise' }),
        os({ status: 'orcamento_enviado' }),
        os({ status: 'aguardando_peca' }),
        os({ status: 'em_servico' }),
        os({ status: 'pronto' }),
        os({ status: 'entregue' }),
        os({ status: 'devolvido' }),
      ],
      HOJE,
    )
    expect(cols.map((c) => [c.titulo, c.ordens.length])).toEqual([
      ['Chegou', 1],
      ['Esperando cliente', 1],
      ['Esperando peça', 1],
      ['Na bancada', 1],
      ['Pronto', 1],
    ])
  })
  it('conta os dias pelo calendário de São Paulo e põe a mais antiga primeiro', () => {
    const [chegou] = montarBancada(
      [os({ criadoEm: '2026-11-27T08:00:00-03:00' }), os({ criadoEm: '2026-11-23T23:30:00-03:00' })],
      HOJE,
    )
    expect(chegou.ordens.map((o) => o.dias)).toEqual([4, 0])
  })
  it('atrasada só quando passou da previsão e ainda não ficou pronta', () => {
    const cols = montarBancada(
      [
        os({ status: 'em_servico', previsaoEntrega: '2026-11-26' }),
        os({ status: 'em_servico', previsaoEntrega: '2026-11-27' }),
        os({ status: 'pronto', previsaoEntrega: '2026-11-20' }),
      ],
      HOJE,
    )
    expect(cols[3].ordens.map((o) => [o.previsaoEntrega, o.atrasada])).toEqual([
      ['2026-11-26', true],
      ['2026-11-27', false],
    ])
    expect(cols[4].ordens[0].atrasada).toBe(false)
  })
})
