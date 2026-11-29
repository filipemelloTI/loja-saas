import type { ResumoOS } from './os'
import { avancosDe, podeMudar, type StatusOS } from './os-status'
import type { Perfil } from './tipos'

/**
 * A bancada do Serviço: as OS em aberto agrupadas pelo que esperam, como aparelhos sobre a manta.
 * Só apresentação; as etapas de verdade continuam em `os-status.ts`.
 */
export type ColunaBancada = { chave: ChaveColuna; titulo: string; ordens: CartaoBancada[] }
export type CartaoBancada = ResumoOS & { dias: number; atrasada: boolean }

const COLUNAS: { chave: ChaveColuna; titulo: string; status: StatusOS[] }[] = [
  { chave: 'chegou', titulo: 'Chegou', status: ['aberta', 'em_analise'] },
  { chave: 'cliente', titulo: 'Esperando cliente', status: ['orcamento_enviado'] },
  { chave: 'peca', titulo: 'Esperando peça', status: ['aguardando_peca'] },
  { chave: 'bancada', titulo: 'Na bancada', status: ['aprovado', 'em_servico', 'recusado'] },
  { chave: 'pronto', titulo: 'Pronto', status: ['pronto', 'pronto_devolucao'] },
]

/** Dia de calendário em São Paulo, para "há quantos dias" e "passou da previsão" não errarem à noite. */
const diaSP = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })

export function montarBancada(ordens: ResumoOS[], hoje: Date = new Date()): ColunaBancada[] {
  const hojeSP = diaSP(hoje)
  const cartao = (o: ResumoOS): CartaoBancada => {
    const dias = Math.max(0, Math.round((Date.parse(hojeSP) - Date.parse(diaSP(new Date(o.criadoEm)))) / 86_400_000))
    const atrasada = !!o.previsaoEntrega && o.previsaoEntrega < hojeSP && o.status !== 'pronto' && o.status !== 'pronto_devolucao'
    return { ...o, dias, atrasada }
  }
  return COLUNAS.map((c) => ({
    chave: c.chave,
    titulo: c.titulo,
    // A mais antiga primeiro: é a que está esperando há mais tempo.
    ordens: ordens.filter((o) => c.status.includes(o.status)).map(cartao).sort((a, b) => b.dias - a.dias || a.numero - b.numero),
  }))
}

export type ChaveColuna = 'chegou' | 'cliente' | 'peca' | 'bancada' | 'pronto'

/** Ao soltar numa coluna, a etapa que a OS ganha: a primeira desta lista que o botão da OS permitiria. */
const DESTINOS: Record<ChaveColuna, StatusOS[]> = {
  chegou: ['em_analise', 'aberta'],
  cliente: ['orcamento_enviado'],
  peca: ['aguardando_peca'],
  bancada: ['em_servico', 'aprovado'],
  pronto: ['pronto', 'pronto_devolucao'],
}

type OSMovel = { status: StatusOS; interna: boolean; deGarantia: boolean }

/**
 * As mesmas mudanças que a tela da OS oferece como botão de etapa (avançar, ou voltar para o Dono).
 * Na OS de cliente, enviar/aprovar/recusar saem do bloco Orçamento, e "entregue" só pelo Entregar:
 * arrastar nunca pula essas regras.
 */
function permitida(os: OSMovel, para: StatusOS, perfil: Perfil): boolean {
  if (para === os.status || para === 'entregue') return false
  const peloOrcamento = !os.interna && !os.deGarantia && ['orcamento_enviado', 'aprovado', 'recusado'].includes(para)
  if (peloOrcamento) return false
  if (avancosDe(os.status).includes(para)) return true
  return podeMudar(os.status, para, perfil).ok
}

/** Etapa que a OS ganha ao soltar na coluna, ou null se não pode ir para lá. */
export function destinoNaColuna(os: OSMovel, coluna: ChaveColuna, perfil: Perfil): StatusOS | null {
  return DESTINOS[coluna].find((s) => permitida(os, s, perfil)) ?? null
}

/** Por que não dá para soltar ali — sempre dizendo o que fazer. */
export function motivoBloqueio(os: OSMovel, coluna: ChaveColuna): string {
  const cliente = !os.interna && !os.deGarantia
  if (coluna === 'cliente' && cliente) return 'Para pedir a resposta do cliente, envie o orçamento no bloco Orçamento da OS.'
  if (coluna === 'bancada' && cliente && (os.status === 'aberta' || os.status === 'em_analise' || os.status === 'orcamento_enviado'))
    return 'O conserto começa quando o orçamento é aprovado: registre a aprovação no bloco Orçamento da OS.'
  return 'Essa OS não pode ir para essa coluna agora. Abra a OS para ver as etapas possíveis.'
}
