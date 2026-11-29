# Redesign "Vitrine iluminada" — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refazer o visual do Gestow na direção "Vitrine iluminada" sem mudar regra, banco ou API.

**Architecture:** Lógica pura da vitrine (agrupar aparelhos, cor por nome, destaque, luz da hora) em `src/lib/vitrine.ts`, testada no Vitest. Desenho em componentes de servidor só com CSS (`src/components/vitrine/*`); único componente de cliente é o palco 3D (troca de cor + relógio). Tokens e tipografia novos em `globals.css` alcançam todas as telas.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind 4, Supabase, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-29-redesign-vitrine-design.md` (protótipo: `…-prototipo.html`).

## Global Constraints
- Só visual: nenhuma mudança em `supabase/`, ações (`acoes.ts`, `*-acoes.ts`) ou cálculo em `src/lib/financeiro.ts`.
- Nenhuma cor crua em JSX; cores dos aparelhos vêm da tabela em `vitrine.ts` e entram por `style={{'--c': hex}}`.
- 3D e efeitos só em CSS; nada de WebGL, imagem ou biblioteca nova.
- Toda animação some em `prefers-reduced-motion: reduce`; telas de operação sem animação.
- Dinheiro na Início só para perfil `dono`; os outros veem contagens.
- Rótulos acessíveis atuais preservados (os E2E buscam por eles).
- Campos ≥ 16 px, alvo ≥ 44 px, contraste AA nos dois temas.

## Review Focus
- Loja sem nenhum aparelho e sem venda no mês → pedestal vazio com texto, sem erro. (teste em Task 1)
- `cor` nula, vazia ou desconhecida ("Grafite fosco") → cinza neutro e nome escrito. (Task 1)
- Muitos modelos (30+) → prateleira com rolagem lateral, sem estourar a largura no celular. (Task 3, conferir no print 400 px)
- Técnico/atendente na Início → nenhum valor em R$. (Task 3, E2E de fundação/serviço já entra como técnico? conferir; senão teste manual no print)
- Aparelho com `entradaEm` exatamente 30 dias → não é parado (regra `parado()` existente reaproveitada). (Task 1)

---

### Task 1: lógica da vitrine
**Files:** Create `src/lib/vitrine.ts`; Test `tests/unit/vitrine.test.ts`

**Interfaces (Produces):**
- `corDoAparelho(nome: string | null): string | null` — hex ou null (desconhecida). Normaliza acento/caixa. Tabela cobre ao menos: preto, meia-noite, grafite, branco, estelar, prata, azul, azul-sierra, verde, verde-alpino, roxo, lilás, rosa, vermelho, (product)red, amarelo, dourado, creme, titânio natural/preto/branco/azul/deserto, cinza, magenta.
- `formaCamera(marca: string): 'apple' | 'samsung' | 'motorola' | 'generica'`
- `type UnidadeVitrine = { id: string; cor: string | null; hex: string | null; parado: boolean; dias: number }`
- `type NichoVitrine = { chave: string; marca: string; modelo: string; armazenamentos: string[]; precoMin: number | null; unidades: UnidadeVitrine[]; parados: number; diasMaisParado: number; camera: ReturnType<typeof formaCamera> }`
- `montarVitrine(aparelhos: Aparelho[], hoje?: Date): NichoVitrine[]` — só `situacao === 'disponivel'`; agrupa por marca+modelo; ordena por nº de unidades desc, depois modelo.
- `type Destaque = { marca: string; modelo: string; vendidos: number | null; lucro: number | null; cores: { nome: string; hex: string | null }[] }`
- `escolherDestaque(nichos: NichoVitrine[], vendidosNoMes: LucroModelo[] | null): Destaque | null` — modelo com mais `quantidade` vendida (desempate por lucro); sem vendas, o nicho com mais unidades; nada → null. Cores = cores distintas em estoque daquele modelo.
- `luzDaHora(hora: number): 'manha' | 'tarde' | 'fim'` — <11 manhã, ≥17 fim.

- [ ] Testes: `corDoAparelho('Meia-noite')` e `('meia noite')` iguais e não nulos; `('Grafite fosco')` → null; `(null)` → null. `formaCamera('Apple')==='apple'`, `('SAMSUNG')==='samsung'`, `('Xiaomi')==='generica'`. `montarVitrine` com 3 iPhone 13 (um com entrada há 41 dias) + 1 Moto vendido → 1 nicho, `parados===1`, `diasMaisParado===41`; aparelho com 30 dias exatos não conta. `escolherDestaque([], null)===null`; com vendas `[{modelo:'Apple iPhone 12',quantidade:3,…},{modelo:'Apple iPhone 13',quantidade:5,…}]` → iPhone 13 com `vendidos:5`; sem vendas → nicho com mais unidades e `vendidos:null`. `luzDaHora(9)==='manha'`, `(14)==='tarde'`, `(18)==='fim'`.
- [ ] `npx vitest run tests/unit/vitrine.test.ts` falha; implementar; passa.
- [ ] Commit `feat(vitrine): lógica de agrupamento, cor e destaque`.

### Task 2: fundação visual (tokens, fonte, componentes base, casca)
**Files:** Modify `src/app/globals.css`, `src/app/layout.tsx` (fonte), `src/components/MenuLoja.tsx`, `src/app/(loja)/layout.tsx`, `src/components/ui/*` (só classes), `DESIGN.md`.
- Fonte de título e texto: Schibsted Grotesk (next/font); mono só para códigos (IMEI, nº).
- `.sobrancelha` vira rótulo em caixa normal, 13 px, peso 600, `tinta-suave` (sem caixa-alta espaçada).
- Paleta neutra fria: papel `#f4f5f7`, tinta `#15181c`, tinta-suave `#4a525c`, linha `#e1e4e8`; trilho claro com item ativo escuro; `marca` continua verde-petróleo para ação principal; par escuro definido. Tokens novos: `vitrine`, `vitrine-2`, `sobre-vitrine`, `sobre-vitrine-suave`, `poeira`, `sobre-poeira`, `saindo`, `sobre-saindo` (iguais nos dois temas, a vitrine é sempre escura).
- Remover "→" decorativo dos links da Início.
- [ ] Prints "antes" de Início, Financeiro, Estoque, Nova venda, Abrir OS, Entrada (desktop 1280 e celular 400) com a loja de demonstração (`tests/demo/`).
- [ ] `npx tsc --noEmit && npm run lint` verdes; E2E `fundacao.spec.ts` verde.
- [ ] Commit `style: paleta, tipografia e casca da Vitrine`.

### Task 3: Início
**Files:** Create `src/components/vitrine/{Aparelho,Prateleira,Palco3D,Contador}.tsx`, `src/app/(loja)/_inicio/dados.ts`; Modify `src/app/(loja)/page.tsx`, `globals.css` (classes `.vitrine*`).
**Consumes:** Task 1.
- `carregarInicio(): Promise<{ perfil; mes: Resumo | null; nichos: NichoVitrine[]; destaque: Destaque | null; repor: ItemEstoque[]; contagens }>` — `mes` e vendidos só para dono com módulo financeiro (`carregarResumoCom`, `lucroDasVendasCom`); estoque via `carregarEstoqueCom`.
- `Palco3D` (client): props `destaque`, `nomeLoja`; hora atual por `Intl` em America/Sao_Paulo; botões de cor com `aria-pressed`; pausa em hover/focus; estático com reduzir movimento.
- Topo: 3 números do mês (dono) com `Contador`; outros perfis: prontos, aparelhos à venda, itens acabando.
- "Acabando no gancho" e "Precisa de você" (avisos atuais, sem mudar `avisos.ts`). Sem estoque: pedestal vazio "Seu destaque aparece aqui quando o primeiro aparelho entrar no estoque."
- Celular (<1024): palco em cima, prateleira com rolagem lateral.
- [ ] Prints antes/depois desktop e celular → mostrar ao usuário.
- [ ] tsc, lint, vitest, E2E `fundacao` + `estoque` verdes. Commit `feat(inicio): vitrine iluminada com destaque do mês`.

### Task 4: Financeiro e Estoque (consulta)
**Files:** Modify `src/app/(loja)/financeiro/page.tsx`, `financeiro/_componentes/casca.tsx`, `src/app/(loja)/estoque/page.tsx`, `estoque/_componentes/lista.tsx`.
- Financeiro: "Quanto sobrou" grande com Entrou/Custou ao lado; lucro por modelo com `Aparelho` desenhado por linha; tabelas iguais.
- Estoque aba aparelhos: `Prateleira` acima da tabela (tabela fica, os E2E usam).
- View Transition 150 ms só nestas telas e na Início (CSS `@view-transition` + `view-transition-name` no aparelho); desligado em reduzir movimento.
- [ ] Prints antes/depois. E2E `financeiro` + `estoque` verdes. Commit.

### Task 5: Operação e detalhe da OS
**Files:** Modify `vendas/nova/page.tsx`, `vendas/_componentes/nova.tsx` (só classes), `servico/nova/page.tsx`, `servico/_componentes/formulario.tsx` (só classes), `estoque/entrada/page.tsx`, `servico/[id]/page.tsx` (aparelho desenhado no topo).
- Números grandes do total da venda; botão principal fixo no rodapé no celular; sem animação.
- [ ] Prints antes/depois. E2E `vendas`, `servico`, `estoque` verdes. Commit.

### Task 6: revisão e entrega
- [ ] impeccable detect + critique; corrigir achados sérios.
- [ ] `npx vitest run`, `npm run test:db`, `npx tsc --noEmit`, `npm run lint`, `npx playwright test`, `npm run build` (matar porta 3100 antes) verdes.
- [ ] `DESIGN.md` final; push; PR com base `plano-15-pendencias-spec`.
