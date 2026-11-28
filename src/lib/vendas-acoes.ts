import type { z } from 'zod'
import type { Dependencias } from '@/lib/os'
import { erroDoBanco, primeiroErro, type Resultado } from '@/lib/resultado'
import { esquemaVenda } from '@/lib/validacoes'
import { saldoPagamento, subtotalVenda } from '@/lib/vendas'

export type DadosVenda = z.input<typeof esquemaVenda>

export const SO_VENDEDOR = 'Só o Dono e o atendente registram vendas.'
export const SO_DONO_CANCELA = 'Só o Dono cancela vendas.'
const reais = (v: number) => v.toFixed(2).replace('.', ',')

/** Registra a venda inteira de uma vez (`registrar_venda` numera, baixa o estoque, recebe a troca e confere tudo de novo). */
export async function registrarVendaCom(deps: Dependencias, dados: DadosVenda): Promise<Resultado & { id?: string }> {
  const lido = esquemaVenda.safeParse(dados)
  if (!lido.success) return { ok: false, erro: primeiroErro(lido.error) }
  const v = lido.data
  const total = subtotalVenda(v.linhas.map((l) => ({ quantidade: l.tipo === 'item' ? l.quantidade : 1, preco: l.preco }))) - v.desconto
  const saldo = saldoPagamento(total, [...v.pagamentos, ...(v.troca ? [{ valor: v.troca.valor }] : [])])
  if (saldo > 0) return { ok: false, erro: `Falta receber R$ ${reais(saldo)}.` }
  if (saldo < 0) return { ok: false, erro: `Os pagamentos passam do total em R$ ${reais(-saldo)}.` }

  const membro = await deps.membroDaSessao()
  if (!membro) return { ok: false, erro: 'Acesso negado' }
  if (membro.perfil === 'tecnico') return { ok: false, erro: SO_VENDEDOR }

  const t = v.troca
  const { data, error } = await deps.supabase.rpc('registrar_venda', {
    p_cliente: v.clienteId ?? null,
    p_itens: v.linhas.map((l) =>
      l.tipo === 'aparelho'
        ? { tipo: 'aparelho', aparelho_id: l.aparelhoId, preco: l.preco }
        : { tipo: 'item', item_id: l.itemId, quantidade: l.quantidade, preco: l.preco },
    ),
    p_desconto: v.desconto,
    p_pagamentos: v.pagamentos.map((p) => ({ forma: p.forma, parcelas: p.forma === 'credito' ? (p.parcelas ?? 1) : null, valor: p.valor })),
    p_observacao: v.observacao ?? null,
    p_troca: t
      ? {
          marca: t.marca,
          modelo: t.modelo,
          cor: t.cor ?? null,
          armazenamento: t.armazenamento ?? null,
          imei: t.imei ?? null,
          bateria: t.bateria ?? null,
          estado: t.estado ?? null,
          situacao: t.situacao,
          preco_venda: t.precoVenda ?? null,
          valor: t.valor,
        }
      : null,
  })
  if (error) return erroDoBanco(error)
  return { ok: true, id: data as string }
}

/** Cancela a venda: itens voltam ao estoque e o aparelho da troca sai. Só o Dono. */
export async function cancelarVendaCom(deps: Dependencias, vendaId: string, motivo: string): Promise<Resultado> {
  if (!vendaId) return { ok: false, erro: 'Dados inválidos' }
  if (!motivo.trim()) return { ok: false, erro: 'Diga o motivo do cancelamento.' }
  const membro = await deps.membroDaSessao()
  if (!membro) return { ok: false, erro: 'Acesso negado' }
  if (membro.perfil !== 'dono') return { ok: false, erro: SO_DONO_CANCELA }
  const { error } = await deps.supabase.rpc('cancelar_venda', { venda: vendaId, motivo: motivo.trim().slice(0, 500) })
  return error ? erroDoBanco(error) : { ok: true }
}
