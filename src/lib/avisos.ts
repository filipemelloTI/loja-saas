import type { SupabaseClient } from '@supabase/supabase-js'
import { parado, repor } from '@/lib/estoque'
import { listarGarantiasCom } from '@/lib/garantia-lista'
import { areaLiberada } from '@/lib/guarda'
import type { Modulo, Perfil } from '@/lib/tipos'

/**
 * Avisos da tela inicial (spec §13): orçamento sem resposta, garantia perto de vencer, custo
 * pendente, estoque abaixo do mínimo e aparelho parado há mais de 30 dias — mais os aparelhos
 * prontos esperando retirada. Sem e-mail nem push: só a lista. Cada aviso respeita o módulo e o perfil.
 */

export type Aviso = {
  chave: 'prontos' | 'orcamentos' | 'garantias' | 'custo' | 'repor' | 'parados'
  tom: 'info' | 'aviso' | 'perigo'
  texto: string
  href: string
}

export type Contagens = {
  prontos: number
  orcamentosSemResposta: number
  diasOrcamento: number
  garantiasVencendo: number
  osComCustoPendente: { id: string; numero: number }[]
  itensRepor: number
  aparelhosParados: number
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

/** Lista de avisos, na ordem de urgência para o balcão. Contagem zero não vira aviso. */
export function montarAvisos(c: Contagens): Aviso[] {
  const avisos: Aviso[] = []
  if (c.prontos > 0)
    avisos.push({
      chave: 'prontos',
      tom: 'info',
      texto: `${plural(c.prontos, 'aparelho pronto esperando', 'aparelhos prontos esperando')} retirada.`,
      href: '/servico?estado=pronto',
    })
  if (c.orcamentosSemResposta > 0)
    avisos.push({
      chave: 'orcamentos',
      tom: 'aviso',
      texto: `${plural(c.orcamentosSemResposta, 'orçamento', 'orçamentos')} sem resposta há mais de ${plural(c.diasOrcamento, 'dia', 'dias')}.`,
      href: '/servico?estado=orcamento_enviado',
    })
  if (c.garantiasVencendo > 0)
    avisos.push({
      chave: 'garantias',
      tom: 'aviso',
      texto: `${plural(c.garantiasVencendo, 'garantia vence', 'garantias vencem')} nos próximos 15 dias.`,
      href: '/servico/garantias',
    })
  if (c.osComCustoPendente.length > 0) {
    const os = c.osComCustoPendente
    avisos.push({
      chave: 'custo',
      tom: 'perigo',
      texto:
        os.length === 1
          ? `A OS nº ${os[0].numero} tem peça sem custo: a entrega fica travada.`
          : `${os.length} OS têm peça sem custo (nº ${os.slice(0, 5).map((o) => o.numero).join(', ')}${os.length > 5 ? '…' : ''}): a entrega fica travada.`,
      href: os.length === 1 ? `/servico/${os[0].id}` : '/servico',
    })
  }
  if (c.itensRepor > 0)
    avisos.push({
      chave: 'repor',
      tom: 'aviso',
      texto: `${plural(c.itensRepor, 'item chegou', 'itens chegaram')} ao estoque mínimo.`,
      href: '/estoque',
    })
  if (c.aparelhosParados > 0)
    avisos.push({
      chave: 'parados',
      tom: 'aviso',
      texto: `${plural(c.aparelhosParados, 'aparelho está', 'aparelhos estão')} à venda há mais de 30 dias.`,
      href: '/estoque?aba=aparelhos',
    })
  return avisos
}

type Linha = Record<string, unknown>

/** Lê só o que o perfil pode ver nos módulos ligados e monta os avisos. */
export async function carregarAvisosCom(
  supabase: SupabaseClient,
  perfil: Perfil,
  modulos: Modulo[],
  hoje: Date = new Date(),
): Promise<Aviso[]> {
  const servico = areaLiberada(perfil, modulos, 'servico')
  const estoque = areaLiberada(perfil, modulos, 'estoque')
  const dono = perfil === 'dono'

  const vazio = Promise.resolve({ data: [] as Linha[], count: 0 })
  const [prontos, cfg, enviados, garantias, pecas, itens, aparelhos] = await Promise.all([
    servico ? supabase.from('ordens_servico').select('id', { count: 'exact', head: true }).eq('status', 'pronto') : vazio,
    servico ? supabase.from('config_loja').select('orcamento_alerta_dias').maybeSingle() : Promise.resolve({ data: null }),
    servico
      ? supabase.from('os_orcamentos').select('atualizado_em, ordens_servico!inner(status)').eq('status', 'enviado').eq('ordens_servico.status', 'orcamento_enviado')
      : vazio,
    servico ? listarGarantiasCom(supabase, hoje) : Promise.resolve([]),
    servico && dono
      ? supabase.from('os_pecas').select('id, item_id, os_id, ordens_servico!inner(numero, status), os_pecas_custo(peca_id)').is('item_id', null).not('ordens_servico.status', 'in', '(entregue,devolvido)')
      : vazio,
    estoque ? supabase.from('estoque_itens').select('quantidade, estoque_minimo, ativo').gt('estoque_minimo', 0) : vazio,
    estoque ? supabase.from('aparelhos').select('situacao, entrada_em').eq('situacao', 'disponivel') : vazio,
  ])

  const diasOrcamento = Number((cfg.data as Linha | null)?.orcamento_alerta_dias ?? 3)
  const limite = hoje.getTime() - diasOrcamento * 86_400_000
  const orcamentosSemResposta = ((enviados.data ?? []) as Linha[]).filter((o) => new Date(o.atualizado_em as string).getTime() < limite).length

  const pendentes = new Map<string, number>()
  for (const p of (pecas.data ?? []) as Linha[]) {
    const custo = p.os_pecas_custo as unknown
    const temCusto = Array.isArray(custo) ? custo.length > 0 : !!custo
    if (!temCusto) pendentes.set(p.os_id as string, (p.ordens_servico as { numero: number }).numero)
  }

  return montarAvisos({
    prontos: (prontos as { count?: number | null }).count ?? 0,
    orcamentosSemResposta,
    diasOrcamento,
    garantiasVencendo: garantias.filter((g) => g.situacao === 'vencendo').length,
    osComCustoPendente: [...pendentes].map(([id, numero]) => ({ id, numero })).sort((a, b) => a.numero - b.numero),
    itensRepor: ((itens.data ?? []) as Linha[]).filter((i) =>
      repor({ quantidade: i.quantidade as number, estoqueMinimo: i.estoque_minimo as number, ativo: i.ativo as boolean }),
    ).length,
    aparelhosParados: ((aparelhos.data ?? []) as Linha[]).filter((a) =>
      parado({ situacao: a.situacao as 'disponivel', entradaEm: a.entrada_em as string }, hoje),
    ).length,
  })
}
