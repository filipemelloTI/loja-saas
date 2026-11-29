# Financeiro — Fase A (resumo do mês, despesas, comissões) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** O Dono vê quanto entrou, quanto custou e quanto sobrou no mês, lança despesas e controla as comissões dos técnicos.

**Architecture:** Uma função `resumo_financeiro(inicio, fim)` (só Dono) agrega no banco, por competência e no fuso de São Paulo: OS entregues (`os_fechamento`), OS devolvidas (pagamentos recebidos), vendas concluídas (`venda_itens_custo`), despesas, compras e comissões por técnico. Tabelas novas `despesas` e `comissao_pagamentos`. Telas em `/financeiro`.

**Spec:** `master-iphone/docs/superpowers/specs/2026-11-22-sistema-completo-design.md` §12 e "Regras do Financeiro" em §13.1.

## Global Constraints

- "Sobrou" por competência: OS na data da entrega (sinal conta junto); OS devolvida conta o que foi recebido na data da devolução; venda na data da venda; venda cancelada não conta.
- Crédito parcelado conta o valor cheio na data.
- Custo de item entra quando é vendido ou usado; compras aparecem à parte ("saiu de caixa em compras").
- Despesas contam na data lançada.
- Comissão: devida por período e registro de pagamento, com saldo por técnico.
- Período padrão: mês corrente (fuso America/Sao_Paulo). Só o Dono vê.
- Fora desta fase: lucro por serviço do catálogo (precisa de regra de rateio), comissão própria visível ao técnico.

## Review Focus

1. Venda cancelada no mês → fora do resumo.
2. OS entregue às 23h do último dia (horário de Brasília) → conta no mês certo.
3. OS de garantia (total 0) → entra o custo, não a receita.
4. Pagamento de comissão maior que o saldo → recusa.
5. Atendente chamando o resumo → recusa.

### Task 1: Banco — `20261129090700_financeiro.sql` + `supabase/tests/financeiro.test.sql`
### Task 2: TypeScript — `src/lib/financeiro.ts` (período, percentuais, ações) + Vitest
### Task 3: Telas — `/financeiro` (resumo, lucro por OS/venda/modelo), `/financeiro/despesas`, `/financeiro/comissoes`
### Task 4: E2E, bateria, pegadinhas, PR
