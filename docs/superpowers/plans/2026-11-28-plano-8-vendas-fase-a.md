# Vendas — Fase A (venda, baixa do estoque, pagamento, recibo) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Dono e atendente registram uma venda de itens do estoque (aparelho por unidade, peça/acessório por quantidade), com desconto e pagamento combinado; o estoque baixa na hora, o Dono vê o lucro, e sai recibo A4/80 mm com termo de garantia e aviso por WhatsApp.

**Architecture:** Uma função `registrar_venda` (security definer) faz tudo numa transação: numera, confere estoque e pagamentos, grava venda/itens/pagamentos, baixa o estoque com movimento `venda` e guarda o custo de cada item em tabela só do Dono. Telas em `/vendas` no padrão de Serviço/Estoque; recibo reaproveita `Documento`.

**Spec:** `master-iphone/docs/superpowers/specs/2026-11-22-sistema-completo-design.md` §10.1, §13.1 (Vendas exige Estoque), §9.3.

## Global Constraints

- Cliente opcional; **obrigatório quando há aparelho** (garantia).
- Aparelho só sai se estiver Disponível ou Reservado; vira Vendido. Item por quantidade não passa do saldo.
- Pagamento combinado: Pix, dinheiro, débito, crédito (1–24 parcelas), só formas ativas na loja; a soma tem de ser igual ao total.
- Desconto em R$ entre 0 e o subtotal.
- Garantia por item: aparelho novo → `garantia_novo_dias`, seminovo → `garantia_seminovo_dias`, peça/acessório → `garantia_acessorio_dias`.
- Lucro = total − custo dos itens; custo e lucro **só o Dono vê**.
- Numeração sequencial por loja a partir de `config_loja.venda_numero_inicial`.
- Perfis: Dono e atendente vendem (técnico não tem a área Vendas).
- Fora desta fase (Fase B): troca com aparelho do cliente e termo de recebimento; cancelamento/devolução de venda.

## Review Focus

1. Aparelho vendido duas vezes (duas vendas simultâneas ou aparelho já vendido) → a segunda é recusada.
2. Pagamentos que não fecham o total → recusa dizendo quanto falta/sobra; nada é gravado nem baixado.
3. Venda de aparelho sem cliente → recusa.
4. Atendente lendo custo/lucro → nada volta.
5. Desconto maior que o subtotal → recusa.

### Task 1: Banco — `20261129090400_vendas.sql` + `supabase/tests/vendas.test.sql`
### Task 2: TypeScript — `src/lib/vendas.ts`, `src/lib/vendas-acoes.ts`, esquemas, Vitest
### Task 3: Telas — `/vendas` (lista), `/vendas/nova`, `/vendas/[id]` (detalhe, lucro do Dono, WhatsApp)
### Task 4: Recibo — `/vendas/[id]/recibo` (A4 e 80 mm) com termo de garantia
### Task 5: E2E, bateria completa, pegadinhas e PR
