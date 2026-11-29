# Estoque — Fase B (peça da OS vinda do estoque, OS interna do aparelho) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Peças da OS podem sair do estoque (baixa na entrega, custo real) e o conserto de um aparelho do estoque vira OS interna cujo custo soma ao aparelho.

**Architecture:** `os_pecas.item_id` liga a peça ao item; `entregar_os` passa a chamar `baixar_pecas_estoque_os`, que confere saldo, baixa, grava movimento `os` e preenche `os_pecas_custo` com o custo médio, tudo na mesma transação da entrega. `ordens_servico.aparelho_estoque_id` liga a OS interna ao aparelho; `abrir_os_aparelho` cria a OS e põe o aparelho em preparação; na entrega o custo das peças soma em `aparelhos_custo`.

**Spec:** `master-iphone/docs/superpowers/specs/2026-11-22-sistema-completo-design.md` §8.5, §9.3, §10.2, §13.1.

## Global Constraints

- Serviço continua funcionando sem Estoque: peça à mão segue igual (§13.1). A opção "do estoque" só aparece com o módulo ligado.
- Técnico/atendente escolhem a peça sem ver custo. Peça do estoque nunca fica "custo pendente" e o Dono não digita custo nela.
- Baixa só na entrega; OS devolvida não baixa nada. Saldo insuficiente barra a entrega: "Falta <item> no estoque: há N, a OS usa M."
- OS de conserto do aparelho é interna, só para aparelho ainda em estoque; o aparelho vai para "Em preparação".
- "Comprar deste fornecedor" fica para o módulo Fornecedores (depende do ranking).

## Review Focus

1. Entrega com saldo insuficiente → nada baixa, nada muda, mensagem clara.
2. Entrega que falha depois da baixa (falta receber) → a baixa é desfeita junto (mesma transação).
3. Dono tentando gravar custo manual numa peça do estoque → recusado.
4. OS devolvida com peça do estoque → saldo intacto.
5. Peça do estoque de outra loja → recusada pela chave composta.

### Task 1: Banco
- Migração `20261129090300_os_pecas_estoque.sql`: coluna, trava de custo manual, `pecas_sem_custo` ignora peça do estoque, `baixar_pecas_estoque_os`, `ordens_servico.aparelho_estoque_id`, `abrir_os_aparelho(aparelho uuid, defeito text) returns uuid`, `entregar_os` com baixa e soma no aparelho.
- pgTAP `supabase/tests/estoque_os.test.sql` cobrindo o Review Focus + custo somado no aparelho.

### Task 2: TypeScript
- `esquemaPeca` ganha `itemId` opcional; `adicionarPecaCom` grava `item_id`; `Peca.itemId`; `abrirOSAparelhoCom`. Vitest.

### Task 3: Telas
- Bloco Peças: "Do estoque" (item, saldo visível, quantidade, preço sugerido pelo preço de venda), selo "Do estoque", aviso de saldo curto; custo do estoque para o Dono = "custo médio na entrega".
- Ficha do aparelho: "Abrir OS de conserto" e lista das OS internas ligadas; OS mostra link para o aparelho.

### Task 4: Fechamento
- E2E: peça do estoque na OS interna do aparelho, entrega baixa o saldo e soma o custo. Bateria, pegadinhas, PR.
