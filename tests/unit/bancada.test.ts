import { destinoNaColuna, montarBancada, motivoBloqueio } from '@/lib/bancada'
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
    deGarantia: false,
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

describe('arrastar na bancada', () => {
  const cli = (status: ResumoOS['status']) => ({ status, interna: false, deGarantia: false })
  const interna = (status: ResumoOS['status']) => ({ status, interna: true, deGarantia: false })

  it('avanços comuns mudam de verdade', () => {
    expect(destinoNaColuna(cli('aberta'), 'chegou', 'atendente')).toBe('em_analise')
    expect(destinoNaColuna(cli('aprovado'), 'peca', 'tecnico')).toBe('aguardando_peca')
    expect(destinoNaColuna(cli('aguardando_peca'), 'bancada', 'tecnico')).toBe('em_servico')
    expect(destinoNaColuna(cli('em_servico'), 'pronto', 'tecnico')).toBe('pronto')
    expect(destinoNaColuna(cli('recusado'), 'pronto', 'atendente')).toBe('pronto_devolucao')
  })
  it('na OS de cliente, orçamento e aprovação ficam com o bloco Orçamento', () => {
    expect(destinoNaColuna(cli('em_analise'), 'cliente', 'dono')).toBeNull()
    expect(destinoNaColuna(cli('aberta'), 'bancada', 'dono')).toBeNull()
    expect(motivoBloqueio(cli('em_analise'), 'cliente')).toMatch(/bloco Orçamento/)
  })
  it('na OS interna ou de garantia, aprovar e enviar valem pelo arraste', () => {
    expect(destinoNaColuna(interna('aberta'), 'bancada', 'tecnico')).toBe('aprovado')
    expect(destinoNaColuna(interna('em_analise'), 'cliente', 'tecnico')).toBe('orcamento_enviado')
    expect(destinoNaColuna({ status: 'aberta', interna: false, deGarantia: true }, 'bancada', 'tecnico')).toBe('aprovado')
  })
  it('voltar etapa só o Dono', () => {
    expect(destinoNaColuna(cli('em_servico'), 'peca', 'tecnico')).toBeNull()
    expect(destinoNaColuna(cli('em_servico'), 'peca', 'dono')).toBe('aguardando_peca')
    expect(destinoNaColuna(cli('pronto'), 'chegou', 'dono')).toBe('em_analise')
  })
  it('soltar na mesma coluna não muda nada', () => {
    expect(destinoNaColuna(cli('em_servico'), 'bancada', 'dono')).toBeNull()
  })
})
