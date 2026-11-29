# Vendas — Fase B (troca de aparelho e cancelamento) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** A venda aceita o aparelho do cliente como parte do pagamento (troca) com termo de recebimento, e o Dono pode cancelar uma venda devolvendo tudo ao estoque.

**Architecture:** `registrar_venda` ganha `p_troca jsonb`: cria o aparelho no estoque (seminovo, custo = valor da avaliação), grava `venda_trocas` e um pagamento `troca`; o movimento de entrada é `troca` com `venda_id`. `cancelar_venda(venda, motivo)` (só Dono) marca a venda como cancelada, devolve itens (entrada `devolucao_cliente` pelo custo da venda), volta aparelhos para Disponível e baixa o aparelho da troca (recusa se ele já foi vendido).

**Spec:** `master-iphone/docs/superpowers/specs/2026-11-22-sistema-completo-design.md` §10.2, §9.2, §9.3.

## Global Constraints

- Troca exige cliente; valor da avaliação > 0 e ≤ total da venda; entra como forma de pagamento "Troca" (não depende das formas ativas da loja).
- Aparelho da troca: seminovo, custo = valor abatido, situação Em preparação ou Disponível, IMEI não pode repetir o estoque ativo.
- Termo de recebimento: cliente declara ser o dono e a origem lícita; dados do aparelho, valor, estado, assinaturas.
- Cancelamento: só Dono, motivo obrigatório, uma vez; venda cancelada fica no histórico com selo e sai do lucro.
- Fotos/checklist detalhado da troca: fora desta fase (estado em texto).

## Review Focus

1. Troca com valor acima do total → recusa, nada gravado.
2. Cancelar venda cujo aparelho de troca já foi vendido → recusa, nada muda.
3. Cancelar duas vezes → recusa.
4. Atendente cancelando → recusa.
5. IMEI da troca igual a aparelho em estoque → recusa.

### Task 1: Banco — `20261129090500_vendas_troca_cancelamento.sql` + `supabase/tests/vendas_troca.test.sql`
### Task 2: TypeScript — esquema de troca, `cancelarVendaCom`, leitura da troca e do status; Vitest
### Task 3: Telas — bloco Troca na nova venda, cancelar no detalhe, selo na lista, `/vendas/[id]/termo-troca`
### Task 4: E2E, bateria, pegadinhas, PR
