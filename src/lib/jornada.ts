import type { StatusOS } from './os-status'

/**
 * A jornada do conserto como o cliente final entende: poucas etapas, em linguagem de balcão.
 * Só apresentação (página de acompanhamento); a máquina de etapas continua em `os-status.ts`.
 */
export type EtapaJornada = { rotulo: string; estado: 'feita' | 'atual' | 'futura' }

export const FRASE_STATUS: Record<StatusOS, string> = {
  aberta: 'Recebemos seu aparelho.',
  em_analise: 'Estamos analisando seu aparelho.',
  orcamento_enviado: 'Seu orçamento está pronto. Confira abaixo e responda.',
  aprovado: 'Orçamento aprovado. Já vamos começar o conserto.',
  recusado: 'Orçamento recusado. Vamos preparar seu aparelho para devolver.',
  aguardando_peca: 'Estamos esperando a peça chegar.',
  em_servico: 'Seu aparelho está na bancada, em conserto.',
  pronto: 'Pronto! Pode vir buscar seu aparelho.',
  pronto_devolucao: 'Seu aparelho está pronto para devolver.',
  entregue: 'Aparelho entregue. Obrigado pela confiança!',
  devolvido: 'Aparelho devolvido.',
}

const CONSERTO = ['Recebido', 'Orçamento', 'No conserto', 'Pronto', 'Entregue'] as const
const DEVOLUCAO = ['Recebido', 'Orçamento', 'Recusado', 'Pronto para devolver', 'Devolvido'] as const

const POSICAO: Record<StatusOS, number> = {
  aberta: 0,
  em_analise: 1,
  orcamento_enviado: 1,
  aprovado: 2,
  aguardando_peca: 2,
  em_servico: 2,
  pronto: 3,
  entregue: 4,
  recusado: 2,
  pronto_devolucao: 3,
  devolvido: 4,
}

/** Etapas para a linha do tempo do cliente; a última concluída de um caminho encerrado vira "feita". */
export function jornada(status: StatusOS): EtapaJornada[] {
  const caminho = status === 'recusado' || status === 'pronto_devolucao' || status === 'devolvido' ? DEVOLUCAO : CONSERTO
  const atual = POSICAO[status]
  const encerrada = status === 'entregue' || status === 'devolvido'
  return caminho.map((rotulo, i) => ({
    rotulo,
    estado: i < atual || (encerrada && i === atual) ? 'feita' : i === atual ? 'atual' : 'futura',
  }))
}

/** Pronto para o cliente vir buscar: a página acende a luz verde. */
export const prontoParaRetirar = (s: StatusOS) => s === 'pronto' || s === 'pronto_devolucao'
