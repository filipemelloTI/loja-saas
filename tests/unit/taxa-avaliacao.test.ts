import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { mudarStatusCom, type Dependencias } from '@/lib/os'
import { taxaDeAvaliacaoCom } from '@/lib/pagamento-acoes'

type Resposta = { data?: unknown; error: { message: string; code?: string } | null }

/** Cliente falso com uma fila de respostas por tabela (mesmo padrão de pecas-acoes.test.ts). */
function clienteFalso(respostas: Partial<Record<string, Resposta[]>> = {}) {
  const cadeia = (tabela: string) => {
    const proxima = () => respostas[tabela]?.shift() ?? { data: null, error: null }
    const c: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'in', 'order', 'limit']) c[m] = vi.fn(() => c)
    c.maybeSingle = vi.fn(async () => proxima())
    c.then = (ok: (r: Resposta) => unknown, falha: (e: unknown) => unknown) => Promise.resolve(proxima()).then(ok, falha)
    return c
  }
  const rpc = vi.fn(async () => ({ data: null, error: null }))
  return { from: vi.fn(cadeia), rpc }
}

const deps = (supabase: ReturnType<typeof clienteFalso>): Dependencias => ({
  membroDaSessao: vi.fn(async () => ({ lojaId: 'L1', perfil: 'atendente' as const })),
  supabase: supabase as unknown as SupabaseClient,
})

const osRecusada = { status: 'pronto_devolucao', interna: false, garantia_de: null }
const taxaLigada = { taxa_avaliacao_ativa: true, taxa_avaliacao_valor: 50 }

describe('taxa de avaliação', () => {
  it('vale só para OS recusada de cliente com a taxa ligada', async () => {
    const ligada = clienteFalso({ ordens_servico: [{ data: osRecusada, error: null }], config_loja: [{ data: taxaLigada, error: null }] })
    expect(await taxaDeAvaliacaoCom(ligada as unknown as SupabaseClient, 'OS1')).toBe(50)

    const desligada = clienteFalso({
      ordens_servico: [{ data: osRecusada, error: null }],
      config_loja: [{ data: { taxa_avaliacao_ativa: false, taxa_avaliacao_valor: 50 }, error: null }],
    })
    expect(await taxaDeAvaliacaoCom(desligada as unknown as SupabaseClient, 'OS1')).toBe(0)

    const interna = clienteFalso({ ordens_servico: [{ data: { ...osRecusada, interna: true }, error: null }], config_loja: [{ data: taxaLigada, error: null }] })
    expect(await taxaDeAvaliacaoCom(interna as unknown as SupabaseClient, 'OS1')).toBe(0)

    const emServico = clienteFalso({ ordens_servico: [{ data: { ...osRecusada, status: 'em_servico' }, error: null }], config_loja: [{ data: taxaLigada, error: null }] })
    expect(await taxaDeAvaliacaoCom(emServico as unknown as SupabaseClient, 'OS1')).toBe(0)
  })

  it('devolução barrada sem a taxa e liberada depois de receber', async () => {
    const semPagar = clienteFalso({
      ordens_servico: [{ data: { status: 'pronto_devolucao' }, error: null }, { data: osRecusada, error: null }],
      config_loja: [{ data: taxaLigada, error: null }],
      os_pagamentos: [{ data: [], error: null }],
    })
    expect(await mudarStatusCom(deps(semPagar), 'OS1', 'devolvido')).toEqual({
      ok: false,
      erro: 'Falta receber a taxa de avaliação (R$ 50,00) antes de devolver.',
    })
    expect(semPagar.rpc).not.toHaveBeenCalled()

    const pago = clienteFalso({
      ordens_servico: [{ data: { status: 'pronto_devolucao' }, error: null }, { data: osRecusada, error: null }],
      config_loja: [{ data: taxaLigada, error: null }],
      os_pagamentos: [{ data: [{ id: 'P1', tipo: 'final', forma: 'pix', parcelas: null, valor: 50, registrado_em: '2026-11-29T10:00:00Z' }], error: null }],
    })
    expect(await mudarStatusCom(deps(pago), 'OS1', 'devolvido')).toEqual({ ok: true })
    expect(pago.rpc).toHaveBeenCalledWith('mudar_status_os', expect.objectContaining({ de: 'pronto_devolucao', para: 'devolvido' }))
  })

  it('sem taxa ligada, devolve normalmente', async () => {
    const semTaxa = clienteFalso({
      ordens_servico: [{ data: { status: 'pronto_devolucao' }, error: null }, { data: osRecusada, error: null }],
      config_loja: [{ data: { taxa_avaliacao_ativa: false, taxa_avaliacao_valor: 0 }, error: null }],
      os_pagamentos: [{ data: [], error: null }],
    })
    expect(await mudarStatusCom(deps(semTaxa), 'OS1', 'devolvido')).toEqual({ ok: true })
  })
})
