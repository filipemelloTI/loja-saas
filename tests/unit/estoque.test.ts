import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { parado, repor, totalEntrada } from '@/lib/estoque'
import { abrirOSAparelhoCom, registrarEntradaCom,registrarSaidaCom, salvarItemCom, SO_DONO_ESTOQUE } from '@/lib/estoque-acoes'
import type { Dependencias } from '@/lib/os'
import type { Perfil } from '@/lib/tipos'

function falso(perfil: Perfil = 'dono', rpc: { error: unknown } = { error: null }) {
  const supabase = { rpc: vi.fn(async () => rpc), from: vi.fn() }
  const d: Dependencias = {
    membroDaSessao: vi.fn(async () => ({ lojaId: 'L1', perfil })),
    supabase: supabase as unknown as SupabaseClient,
  }
  return { d, supabase }
}

const peca = { tipo: 'item' as const, itemId: 'I1', quantidade: 2, custo: 10 }

describe('alertas do estoque', () => {
  it('repor só com mínimo definido, ao chegar nele', () => {
    expect(repor({ quantidade: 0, estoqueMinimo: 0, ativo: true })).toBe(false)
    expect(repor({ quantidade: 2, estoqueMinimo: 2, ativo: true })).toBe(true)
    expect(repor({ quantidade: 3, estoqueMinimo: 2, ativo: true })).toBe(false)
    expect(repor({ quantidade: 0, estoqueMinimo: 2, ativo: false })).toBe(false)
  })

  it('parado: disponível há mais de 30 dias; reservado nunca', () => {
    const hoje = new Date('2026-12-31T12:00:00Z')
    expect(parado({ situacao: 'disponivel', entradaEm: '2026-11-30T11:00:00Z' }, hoje)).toBe(true)
    expect(parado({ situacao: 'disponivel', entradaEm: '2026-12-02T12:00:00Z' }, hoje)).toBe(false)
    expect(parado({ situacao: 'reservado', entradaEm: '2026-01-01T12:00:00Z' }, hoje)).toBe(false)
  })

  it('total da entrada soma quantidade × custo, aparelho conta 1', () => {
    expect(totalEntrada([{ quantidade: 2, custo: 10.1 }, { custo: 1800 }, { quantidade: 3 }])).toBe(1820.2)
  })
})

describe('entrada de estoque', () => {
  it('recusa entrada sem linhas e compra sem fornecedor, sem ir ao banco', async () => {
    const { d, supabase } = falso()
    expect(await registrarEntradaCom(d, { motivo: 'inventario', linhas: [] })).toEqual({ ok: false, erro: 'Inclua ao menos um item na entrada.' })
    expect(await registrarEntradaCom(d, { motivo: 'compra', linhas: [peca] })).toEqual({ ok: false, erro: 'Escolha o fornecedor da compra.' })
    expect(await registrarEntradaCom(d, { motivo: 'inventario', linhas: [{ ...peca, custo: undefined }] })).toEqual({
      ok: false,
      erro: 'Informe o custo de cada item.',
    })
    expect(supabase.rpc).not.toHaveBeenCalled()
  })

  it('só o Dono registra', async () => {
    const { d, supabase } = falso('tecnico')
    expect(await registrarEntradaCom(d, { motivo: 'inventario', linhas: [peca] })).toEqual({ ok: false, erro: SO_DONO_ESTOQUE })
    expect(await registrarSaidaCom(d, { itemId: 'I1' }, { motivo: 'perda', quantidade: 1 })).toEqual({ ok: false, erro: SO_DONO_ESTOQUE })
    expect(await salvarItemCom(d, null, { tipo: 'peca', nome: 'Tela', estoqueMinimo: 0, ativo: true })).toEqual({ ok: false, erro: SO_DONO_ESTOQUE })
    expect(supabase.rpc).not.toHaveBeenCalled()
  })

  it('manda a compra com fornecedor e as linhas no formato do banco', async () => {
    const { d, supabase } = falso()
    const r = await registrarEntradaCom(d, {
      motivo: 'compra',
      fornecedorId: 'F1',
      data: '2026-11-28',
      formaPagamento: 'pix',
      linhas: [
        { tipo: 'item', nome: 'Película', tipoItem: 'acessorio', quantidade: 10, custo: 2 },
        { tipo: 'aparelho', marca: 'Apple', modelo: 'iPhone 12', condicao: 'seminovo', situacao: 'disponivel', custo: 1800, imei: '' },
      ],
    })
    expect(r).toEqual({ ok: true })
    expect(supabase.rpc).toHaveBeenCalledWith('registrar_entrada', {
      p_motivo: 'compra',
      p_fornecedor: 'F1',
      p_data: '2026-11-28',
      p_forma: 'pix',
      p_observacao: null,
      p_itens: [
        { tipo: 'item', item_id: null, nome: 'Película', tipo_item: 'acessorio', quantidade: 10, custo: 2 },
        expect.objectContaining({ tipo: 'aparelho', marca: 'Apple', imei: null, custo: 1800, situacao: 'disponivel' }),
      ],
    })
  })

  it('erro do banco (saldo) chega em português', async () => {
    const { d } = falso('dono', { error: { code: 'P0001', message: 'Só há 4 em estoque.' } })
    expect(await registrarSaidaCom(d, { itemId: 'I1' }, { motivo: 'perda', quantidade: 5 })).toEqual({ ok: false, erro: 'Só há 4 em estoque.' })
  })

  it('OS de conserto do aparelho: qualquer perfil, defeito obrigatório', async () => {
    const { d, supabase } = falso('tecnico')
    expect(await abrirOSAparelhoCom(d, 'A1', '  ')).toEqual({ ok: false, erro: 'Descreva o que precisa ser feito no aparelho.' })
    supabase.rpc.mockResolvedValueOnce({ data: 'OS9', error: null } as never)
    expect(await abrirOSAparelhoCom(d, 'A1', ' Trocar tela ')).toEqual({ ok: true, id: 'OS9' })
    expect(supabase.rpc).toHaveBeenCalledWith('abrir_os_aparelho', { aparelho: 'A1', defeito: 'Trocar tela' })
  })

  it('saída de aparelho não manda quantidade', async () => {
    const { d, supabase } = falso()
    await registrarSaidaCom(d, { aparelhoId: 'A1' }, { motivo: 'ajuste', quantidade: 1 })
    expect(supabase.rpc).toHaveBeenCalledWith('registrar_saida', expect.objectContaining({ p_item: null, p_aparelho: 'A1', p_quantidade: null }))
  })
})
