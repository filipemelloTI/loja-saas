import type { z } from 'zod'
import type { Dependencias } from '@/lib/os'
import { erroDoBanco, primeiroErro, type Resultado } from '@/lib/resultado'
import { esquemaVenda } from '@/lib/validacoes'
import { saldoPagamento, subtotalVenda } from '@/lib/vendas'

export type DadosVenda = z.input<typeof esquemaVenda>

export const SO_VENDEDOR = 'Só o Dono e o atendente registram vendas.'
const reais = (v: number) => v.toFixed(2).replace('.', ',')

/** Registra a venda inteira de uma vez (`registrar_venda` numera, baixa o estoque e confere tudo de novo). */
export async function registrarVendaCom(deps: Dependencias, dados: DadosVenda): Promise<Resultado & { id?: string }> {
  const lido = esquemaVenda.safeParse(dados)
  if (!lido.success) return { ok: false, erro: primeiroErro(lido.error) }
  const v = lido.data
  const total = subtotalVenda(v.linhas.map((l) => ({ quantidade: l.tipo === 'item' ? l.quantidade : 1, preco: l.preco }))) - v.desconto
  const saldo = saldoPagamento(total, v.pagamentos)
  if (saldo > 0) return { ok: false, erro: `Falta receber R$ ${reais(saldo)}.` }
  if (saldo < 0) return { ok: false, erro: `Os pagamentos passam do total em R$ ${reais(-saldo)}.` }

  const membro = await deps.membroDaSessao()
  if (!membro) return { ok: false, erro: 'Acesso negado' }
  if (membro.perfil === 'tecnico') return { ok: false, erro: SO_VENDEDOR }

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
  })
  if (error) return erroDoBanco(error)
  return { ok: true, id: data as string }
}
