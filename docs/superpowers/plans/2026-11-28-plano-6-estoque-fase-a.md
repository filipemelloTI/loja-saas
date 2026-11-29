# Estoque — Fase A (cadastro, entradas, saídas, histórico) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A loja passa a controlar peças, acessórios e aparelhos: cadastra, dá entrada (compra de fornecedor, inventário inicial, devolução de cliente), dá saída manual (perda, devolução ao fornecedor, ajuste), vê o histórico e os alertas de reposição e de aparelho parado.

**Architecture:** Tabelas por loja com RLS no padrão do projeto; custo sempre em tabela à parte que só o Dono lê (`*_custo`). Quantidade e situação só mudam por duas funções `security definer` (`registrar_entrada`, `registrar_saida`) que gravam o movimento junto, então o histórico nunca diverge do saldo. Telas em `/estoque` no padrão das telas de Serviço (Server Components + Server Actions + `refresh()`).

**Tech Stack:** Next.js 16 App Router, Supabase Postgres + RLS, pgTAP, Vitest, Playwright, Zod, Tailwind 4 com DESIGN.md.

**Spec:** `C:\Users\Usuário\Desktop\Projetos\master-iphone\docs\superpowers\specs\2026-11-22-sistema-completo-design.md` (§9, §13, §13.1)

## Global Constraints

- Custo (médio do item, do aparelho, de cada movimento, compras e fornecedores) **só o Dono vê**. Técnico e atendente consultam quantidades, situação e preço de venda.
- Toda entrada e saída grava movimento: item/aparelho, quantidade, custo, motivo, documento de origem (compra), quem e quando (§9.4).
- Custo médio do item por quantidade: `(qtd_atual × médio_atual + qtd × custo) ÷ (qtd_atual + qtd)`, só em entradas com custo (compra, inventário). Saída usa o médio atual. Devolução de cliente entra pelo médio atual.
- Aparelho por unidade: situação `em_preparacao | disponivel | reservado | vendido | baixado`. `vendido` fica para Vendas; `baixado` = saiu por perda, devolução ao fornecedor ou ajuste.
- Fornecedor é o cadastro único que o módulo Fornecedores vai usar (nome, telefones, ativo).
- Alertas: item com mínimo > 0 e quantidade ≤ mínimo ("Repor"); aparelho disponível há mais de 30 dias ("Parado").
- Design: DESIGN.md, componentes `Cartao`, `Selo`, `Botao`, `Campo`, `Retorno`, `TabelaResponsiva`; dados dinâmicos atrás de `<Suspense>`.
- Fora desta fase (Fase B): peça da OS vinda do estoque com baixa na entrega, custo de OS interna somado ao aparelho, "comprar deste fornecedor".

## Review Focus

1. Saída maior que o saldo → recusa com "Só há N em estoque." e nada muda.
2. Dois IMEIs iguais em estoque ativo → recusa; o mesmo IMEI pode voltar depois de vendido/baixado.
3. Técnico/atendente tentando ler custo (tabelas `*_custo`, compras, fornecedores) → nada volta.
4. Update direto de `quantidade` ou situação `vendido`/`baixado` por usuário → recusado pelo trigger.
5. Entrada de item novo com nome já existente (maiúsculas/espaços diferentes) → soma no item existente, não duplica.

---

### Task 1: Banco do estoque

**Files:**
- Create: `supabase/migrations/20261129090100_estoque.sql`, `supabase/migrations/20261129090200_estoque_funcoes.sql`
- Test: `supabase/tests/estoque.test.sql`

**Produces:**
- Tabelas `fornecedores`, `estoque_itens` (+`estoque_itens_custo`), `aparelhos` (+`aparelhos_custo`), `compras`, `estoque_movimentos` (+`estoque_movimentos_custo`).
- `registrar_entrada(p_motivo text, p_fornecedor uuid, p_data date, p_forma text, p_observacao text, p_itens jsonb) returns uuid` (id da compra ou null). Linha `{"tipo":"item","item_id"|"nome"+"tipo_item","quantidade","custo"}` ou `{"tipo":"aparelho","marca","modelo","cor","armazenamento","condicao","bateria","imei","preco_venda","situacao","custo"}`.
- `registrar_saida(p_item uuid, p_aparelho uuid, p_quantidade int, p_motivo text, p_observacao text) returns void`.

- [ ] Testes pgTAP: Dono dá entrada de compra (2 un. a 10 + 2 un. a 20 → médio 15, qtd 4); saída de 5 recusada "Só há 4 em estoque."; saída de 1 grava movimento com custo 15; aparelho entra disponível, IMEI repetido recusado, baixa vira `baixado` e IMEI pode entrar de novo; técnico lê itens e movimentos mas não custo/compras/fornecedores; técnico não chama as funções ("Só o Dono"); update direto de quantidade recusado; nome repetido soma no mesmo item; outra loja não vê nada.
- [ ] Rodar `npx supabase test db` → falha; escrever migrações; rodar → passa.
- [ ] Commit.

### Task 2: Regras e ações em TypeScript

**Files:**
- Create: `src/lib/estoque.ts` (tipos, `repor(item)`, `parado(aparelho, hoje)`, `totalEntrada(linhas)`, carregadores), `src/lib/estoque-acoes.ts` (`salvarItemCom`, `salvarAparelhoCom`, `registrarEntradaCom`, `registrarSaidaCom`, `salvarFornecedorCom`)
- Modify: `src/lib/validacoes.ts` (esquemas de item, aparelho, entrada, saída, fornecedor)
- Test: `tests/unit/estoque.test.ts`

- [ ] Testes: `repor` (mínimo 0 nunca; 2/2 sim; 3/2 não), `parado` (31 dias disponível sim; reservado nunca), `totalEntrada`, entrada sem linhas recusada, compra sem fornecedor recusada, não-Dono recusado sem ir ao banco, rpc chamado com o jsonb esperado.
- [ ] Implementar; Vitest passa; commit.

### Task 3: Telas de consulta e cadastro

**Files:**
- Modify: `src/app/(loja)/estoque/page.tsx`
- Create: `src/app/(loja)/estoque/{dados.ts,acoes.ts}`, `_componentes/{lista.tsx,item-form.tsx,aparelho-form.tsx,saida.tsx,historico.tsx}`, `itens/novo/page.tsx`, `itens/[id]/page.tsx`, `aparelhos/[id]/page.tsx`

- [ ] `/estoque`: abas Peças e acessórios / Aparelhos / Movimentações (`?aba=`), busca (`?q=`), selos Repor e Parado, contagem de alertas no topo; Dono vê custo médio e os botões Registrar entrada / Novo item.
- [ ] Ficha do item e do aparelho: dados, edição (Dono), situação do aparelho (Dono: em preparação/disponível/reservado), saída (Dono), histórico de movimentos.
- [ ] tsc, lint; conferir no navegador; commit.

### Task 4: Tela de entrada

**Files:**
- Create: `src/app/(loja)/estoque/entrada/page.tsx`, `_componentes/entrada.tsx`

- [ ] Motivo (compra / inventário inicial / devolução de cliente), fornecedor (lista + "novo fornecedor" no próprio formulário), data, forma de pagamento, linhas de peça/acessório (existente ou novo por nome) e de aparelho, total ao vivo; depois de salvar volta para `/estoque`.
- [ ] tsc, lint; conferir no navegador; commit.

### Task 5: Fechamento

- [ ] E2E `tests/e2e/estoque.spec.ts`: Dono registra compra (peça + aparelho), vê saldo e custo médio, dá saída de perda; técnico vê o item sem custo.
- [ ] pgTAP, Vitest, Playwright, tsc, lint, build; pegadinhas em `docs/implantacao.md`; PR.
