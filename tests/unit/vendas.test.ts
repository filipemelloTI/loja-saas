import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Dependencias } from '@/lib/os'
import type { Perfil } from '@/lib/tipos'
import { cancelarVendaCom, registrarVendaCom, SO_DONO_CANCELA, SO_VENDEDOR } from '@/lib/vendas-acoes'
import { rotuloPagamento, saldoPagamento, subtotalVenda, textoGarantia } from '@/lib/vendas'

const AP = '11111111-1111-4111-8111-111111111111'
const IT = '22222222-2222-4222-8222-222222222222'
const CLI = '33333333-3333-4333-8333-333333333333'

function falso(perfil: Perfil = 'atendente', rpc: { data?: unknown; error: unknown } = { data: 'V1', error: null }) {
  const supabase = { rpc: vi.fn(async () => rpc) }
  const d: Dependencias = {
    membroDaSessao: vi.fn(async () => ({ lojaId: 'L1', perfil })),
    supabase: supabase as unknown as SupabaseClient,
  }
  return { d, supabase }
}

const capinha = { tipo: 'item' as const, itemId: IT, quantidade: 2, preco: 30 }
const iphone = { tipo: 'aparelho' as const, aparelhoId: AP, preco: 2500 }

describe('contas da venda', () => {
  it('subtotal, saldo de pagamento sem erro de centavos', () => {
    expect(subtotalVenda([{ quantidade: 3, preco: 0.1 }, { preco: 2500 }])).toBe(2500.3)
    expect(saldoPagamento(60, [{ valor: 50 }])).toBe(10)
    expect(saldoPagamento(0.3, [{ valor: 0.1 }, { valor: 0.2 }])).toBe(0)
    expect(saldoPagamento(60, [{ valor: 70 }])).toBe(-10)
  })

  it('textos de garantia e pagamento', () => {
    expect(textoGarantia(0)).toBe('Sem garantia')
    expect(textoGarantia(90)).toBe('90 dias')
    expect(textoGarantia(365)).toBe('1 ano')
    expect(rotuloPagamento({ forma: 'credito', parcelas: 10, valor: 1 })).toBe('Crédito em 10x')
    expect(rotuloPagamento({ forma: 'pix', parcelas: null, valor: 1 })).toBe('Pix')
  })
})

describe('registrar venda', () => {
  it('pagamento que não fecha, aparelho sem cliente e técnico param antes do banco', async () => {
    const { d, supabase } = falso()
    expect(await registrarVendaCom(d, { linhas: [capinha], desconto: 0, pagamentos: [{ forma: 'pix', valor: 50 }] })).toEqual({
      ok: false,
      erro: 'Falta receber R$ 10,00.',
    })
    expect(await registrarVendaCom(d, { linhas: [iphone], desconto: 0, pagamentos: [{ forma: 'pix', valor: 2500 }] })).toEqual({
      ok: false,
      erro: 'Venda de aparelho precisa do cliente, por causa da garantia.',
    })
    expect(await registrarVendaCom(d, { linhas: [capinha], desconto: 61, pagamentos: [] })).toEqual({
      ok: false,
      erro: 'O desconto precisa ficar entre zero e o subtotal.',
    })
    const tec = falso('tecnico')
    expect(await registrarVendaCom(tec.d, { linhas: [capinha], desconto: 0, pagamentos: [{ forma: 'pix', valor: 60 }] })).toEqual({
      ok: false,
      erro: SO_VENDEDOR,
    })
    expect(supabase.rpc).not.toHaveBeenCalled()
    expect(tec.supabase.rpc).not.toHaveBeenCalled()
  })

  it('manda a venda no formato do banco e devolve o id', async () => {
    const { d, supabase } = falso()
    const r = await registrarVendaCom(d, {
      clienteId: CLI,
      linhas: [iphone, capinha],
      desconto: 60,
      pagamentos: [
        { forma: 'pix', valor: 1000 },
        { forma: 'credito', parcelas: 10, valor: 1500 },
      ],
    })
    expect(r).toEqual({ ok: true, id: 'V1' })
    expect(supabase.rpc).toHaveBeenCalledWith('registrar_venda', {
      p_cliente: CLI,
      p_itens: [
        { tipo: 'aparelho', aparelho_id: AP, preco: 2500 },
        { tipo: 'item', item_id: IT, quantidade: 2, preco: 30 },
      ],
      p_desconto: 60,
      p_pagamentos: [
        { forma: 'pix', parcelas: null, valor: 1000 },
        { forma: 'credito', parcelas: 10, valor: 1500 },
      ],
      p_observacao: null,
      p_troca: null,
    })
  })

  it('troca: exige cliente, não passa do total e conta como pagamento', async () => {
    const { d, supabase } = falso()
    const troca = { marca: 'Apple', modelo: 'iPhone 11', situacao: 'em_preparacao' as const, valor: 1200, estado: 'Tela riscada' }
    expect(await registrarVendaCom(d, { linhas: [capinha], desconto: 0, pagamentos: [], troca: { ...troca, valor: 60 } })).toEqual({
      ok: false,
      erro: 'Troca precisa do cliente, por causa do termo de recebimento.',
    })
    expect(await registrarVendaCom(d, { clienteId: CLI, linhas: [capinha], desconto: 0, pagamentos: [], troca })).toEqual({
      ok: false,
      erro: 'O valor da troca passa do total da venda.',
    })
    expect(supabase.rpc).not.toHaveBeenCalled()

    const r = await registrarVendaCom(d, {
      clienteId: CLI,
      linhas: [iphone],
      desconto: 0,
      pagamentos: [{ forma: 'pix', valor: 1300 }],
      troca,
    })
    expect(r).toEqual({ ok: true, id: 'V1' })
    expect(supabase.rpc).toHaveBeenCalledWith(
      'registrar_venda',
      expect.objectContaining({ p_troca: expect.objectContaining({ modelo: 'iPhone 11', valor: 1200, situacao: 'em_preparacao', imei: null }) }),
    )
  })

  it('cancelar: só o Dono, com motivo', async () => {
    const atend = falso('atendente')
    expect(await cancelarVendaCom(atend.d, 'V1', 'Desistiu')).toEqual({ ok: false, erro: SO_DONO_CANCELA })
    const dono = falso('dono', { error: null })
    expect(await cancelarVendaCom(dono.d, 'V1', '  ')).toEqual({ ok: false, erro: 'Diga o motivo do cancelamento.' })
    expect(await cancelarVendaCom(dono.d, 'V1', ' Desistiu ')).toEqual({ ok: true })
    expect(dono.supabase.rpc).toHaveBeenCalledWith('cancelar_venda', { venda: 'V1', motivo: 'Desistiu' })
    expect(atend.supabase.rpc).not.toHaveBeenCalled()
  })

  it('erro do banco (aparelho já vendido) chega em português', async () => {
    const msg = 'O aparelho iPhone 12 não está mais no estoque.'
    const { d } = falso('dono', { error: { code: 'P0001', message: msg } })
    expect(
      await registrarVendaCom(d, { clienteId: CLI, linhas: [iphone], desconto: 0, pagamentos: [{ forma: 'pix', valor: 2500 }] }),
    ).toEqual({ ok: false, erro: msg })
  })
})
