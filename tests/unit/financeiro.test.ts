import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { calcularResumo, pagarComissaoCom, periodoDoMes, salvarDespesaCom, SO_DONO_FINANCEIRO } from '@/lib/financeiro'
import type { Dependencias } from '@/lib/os'
import type { Perfil } from '@/lib/tipos'

function falso(perfil: Perfil = 'dono') {
  const cadeia = { insert: vi.fn(async () => ({ error: null })) }
  const supabase = { rpc: vi.fn(async () => ({ error: null })), from: vi.fn(() => cadeia) }
  const d: Dependencias = {
    membroDaSessao: vi.fn(async () => ({ lojaId: 'L1', perfil })),
    supabase: supabase as unknown as SupabaseClient,
  }
  return { d, supabase, cadeia }
}

describe('período', () => {
  it('mês do filtro, com vizinhos e último dia certo', () => {
    expect(periodoDoMes('2026-02')).toMatchObject({ inicio: '2026-02-01', fim: '2026-02-28', anterior: '2026-01', proximo: '2026-03', rotulo: 'fevereiro de 2026' })
    expect(periodoDoMes('2026-12')).toMatchObject({ fim: '2026-12-31', proximo: '2027-01' })
    expect(periodoDoMes('2028-02').fim).toBe('2028-02-29')
  })

  it('sem filtro (ou inválido) usa o mês corrente em São Paulo', () => {
    // 01/12 às 01h UTC ainda é 30/11 em São Paulo.
    expect(periodoDoMes(undefined, new Date('2026-12-01T01:00:00Z')).mes).toBe('2026-11')
    expect(periodoDoMes('2026-13', new Date('2026-12-01T12:00:00Z')).mes).toBe('2026-12')
  })
})

describe('resumo', () => {
  it('sobrou = entrou − custos − comissões − despesas; compras à parte', () => {
    const r = calcularResumo({
      os: { quantidade: 2, receita: 1000, custo: 300, comissao: 105 },
      devolucoes: { quantidade: 1, receita: 50 },
      vendas: { quantidade: 3, receita: 2950, custo: 1820 },
      despesas: 500,
      compras: 4000,
      comissoes: [{ membro_id: 'M1', nome: 'Tec', devido_periodo: 105, pago_periodo: 0, saldo: 105 }],
    })
    expect(r.entrou).toBe(4000)
    expect(r.sobrou).toBe(1275)
    expect(r.percentual).toBe(31.9)
    expect(r.compras).toBe(4000)
    expect(r.porTecnico[0]).toEqual({ membroId: 'M1', nome: 'Tec', devidoPeriodo: 105, pagoPeriodo: 0, saldo: 105 })
  })

  it('sem entrada, sem percentual', () => {
    expect(calcularResumo({ despesas: 100 }).percentual).toBeNull()
    expect(calcularResumo({ despesas: 100 }).sobrou).toBe(-100)
  })
})

describe('ações', () => {
  it('despesa: validação e só o Dono', async () => {
    const base = { data: '2026-11-05', descricao: 'Aluguel', categoria: 'fixa', valor: 1500 }
    expect(await salvarDespesaCom(falso('atendente').d, base)).toEqual({ ok: false, erro: SO_DONO_FINANCEIRO })
    expect(await salvarDespesaCom(falso().d, { ...base, valor: 0 })).toEqual({ ok: false, erro: 'Informe o valor da despesa.' })
    expect(await salvarDespesaCom(falso().d, { ...base, categoria: 'x' })).toEqual({ ok: false, erro: 'Escolha fixa ou variável.' })
    const { d, cadeia } = falso()
    expect(await salvarDespesaCom(d, { ...base, descricao: ' Aluguel ' })).toEqual({ ok: true })
    expect(cadeia.insert).toHaveBeenCalledWith({ loja_id: 'L1', data: '2026-11-05', descricao: 'Aluguel', categoria: 'fixa', valor: 1500 })
  })

  it('pagamento de comissão vai para a função do banco', async () => {
    const { d, supabase } = falso()
    expect(await pagarComissaoCom(d, { membroId: 'M1', valor: 100, data: '2026-11-30', observacao: 'Pix' })).toEqual({ ok: true })
    expect(supabase.rpc).toHaveBeenCalledWith('registrar_pagamento_comissao', { p_membro: 'M1', p_valor: 100, p_data: '2026-11-30', p_observacao: 'Pix' })
  })
})
