# Fornecedores — Fase A (listas coladas, parser, DePara, matriz) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** O Dono cola a lista de preços de um fornecedor; o sistema extrai cada produto/cor/preço, aplica o DePara e mostra a matriz de preços por produto com ranking de fornecedores.

**Architecture:** Parser determinístico da POC (master-iphone `docs/codigo-dividir-blocos.js` + `docs/codigo-code-node.js`) portado para TypeScript puro e testado (`src/lib/listas/parser.ts`). Banco guarda a lista (texto original), os itens extraídos e os erros; DePara é tabela por loja aplicada **na leitura** da matriz. Matriz é calculada em TypeScript (`src/lib/listas/matriz.ts`) a partir das listas ativas e da anterior de cada fornecedor.

**Spec:** `master-iphone/docs/superpowers/specs/2026-11-22-sistema-completo-design.md` §11; POC `master-iphone/docs/spec-master-iphone.md`.

## Global Constraints

- Só o Dono acessa (preços de custo).
- Extrair o máximo de informação; **cor muda preço — nunca descartar nem adivinhar cor**; condição (Lacrado/CPO/Seminovo), região, bateria.
- **Lista nova de um fornecedor desativa a anterior inteira**; a matriz usa só a lista ativa de cada fornecedor.
- DePara aplicado na leitura: corrigir o DePara corrige a matriz na hora, sem reprocessar.
- Erros: blocos sem preço reconhecido ficam com o texto original; corrigir pode criar a regra de DePara.
- Matriz: por produto, ranking com preço, Dif. do 1º, Dif. %, data, variação contra a lista anterior do mesmo fornecedor, Melhor/Pior só quando há diferença de preço. Filtros por produto, fornecedor, condição.
- Fora desta fase (Fase B): recebimento pela Datafy/WhatsApp, migração da planilha da POC, "comprar deste fornecedor", IA de reserva.

## Review Focus

1. Lista com cores em linhas separadas do preço (preço do bloco vale para as cores seguintes).
2. Preço em formatos "7,000.00", "R$8900", "💰8700", "R$ 8.700".
3. Lista nova do mesmo fornecedor → a anterior some da matriz, mas a variação usa ela.
4. Fornecedor com o mesmo produto em duas cores → duas linhas, nunca mescladas.
5. Bloco sem preço → vai para Erros com o texto original.

### Task 1: Parser — `src/lib/listas/parser.ts` + `tests/unit/parser-listas.test.ts`
### Task 2: Banco — `20261129090600_listas_fornecedor.sql` + pgTAP
### Task 3: Matriz — `src/lib/listas/matriz.ts` + testes; ações (registrar lista, DePara, fornecedores)
### Task 4: Telas — `/fornecedores` (matriz), `/fornecedores/listas`, `/fornecedores/nova-lista`, `/fornecedores/depara`, `/fornecedores/cadastro`
### Task 5: E2E, bateria, pegadinhas, PR
