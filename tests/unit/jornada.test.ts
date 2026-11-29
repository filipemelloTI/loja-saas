import { FRASE_STATUS, jornada, prontoParaRetirar } from '@/lib/jornada'
import { ROTULO_STATUS, type StatusOS } from '@/lib/os-status'

const estados = (s: StatusOS) => jornada(s).map((e) => e.estado)

describe('jornada do cliente', () => {
  it('tem frase para todas as etapas do banco', () => {
    for (const s of Object.keys(ROTULO_STATUS) as StatusOS[]) expect(FRASE_STATUS[s]).toBeTruthy()
  })
  it('conserto: em serviço é a 3ª etapa', () => {
    expect(jornada('em_servico').map((e) => e.rotulo)).toEqual(['Recebido', 'Orçamento', 'No conserto', 'Pronto', 'Entregue'])
    expect(estados('em_servico')).toEqual(['feita', 'feita', 'atual', 'futura', 'futura'])
  })
  it('entregue fecha tudo como feito', () => {
    expect(estados('entregue')).toEqual(['feita', 'feita', 'feita', 'feita', 'feita'])
  })
  it('recusado segue o caminho de devolução', () => {
    expect(jornada('recusado')[2]).toEqual({ rotulo: 'Recusado', estado: 'atual' })
    expect(estados('devolvido').every((e) => e === 'feita')).toBe(true)
  })
  it('luz verde só quando dá para retirar', () => {
    expect(prontoParaRetirar('pronto')).toBe(true)
    expect(prontoParaRetirar('pronto_devolucao')).toBe(true)
    expect(prontoParaRetirar('em_servico')).toBe(false)
  })
})
