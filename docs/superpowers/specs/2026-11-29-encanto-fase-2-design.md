# Encanto, fase 2 — design curto

Aprovado pelo usuário em 2026-11-29 ("faça na ordem que sugeriu"). Continua a direção
"Vitrine iluminada" (`2026-11-29-redesign-vitrine-design.md`). Só visual e navegação: nenhuma
regra de negócio, cálculo ou tabela muda.

## Por quê
Fazer a pessoa ter vontade de usar o sistema, com encanto que também ajuda a trabalhar. Sem gamificação.

## 1. Vitrine interativa (Início)
- Clicar num aparelho da prateleira faz ele "voar" para o pedestal (View Transitions do navegador)
  e girar no lugar do destaque, na cor dele. Sem suporte ou com "reduzir movimento": troca direto.
- Ficha ao lado do palco: modelo, cor, armazenamento, preço, condição, bateria, final do IMEI, dias
  na loja (com etiqueta de parado), margem (só o Dono). Botões "Vender este" (abre Nova venda com o
  aparelho já incluído; só quem vende) e "Ver ficha" (detalhe do aparelho).
- "Voltar ao destaque" e Esc devolvem o destaque do mês.
- Nova venda aceita `?aparelho=<id>` e já começa com ele na lista (se estiver disponível).

## 2. Página de acompanhamento do cliente (`/acompanhar/[token]`)
- Aparelho do cliente desenhado e linha do tempo das etapas com a atual em destaque; continua
  pública e sem dados sensíveis além do que já mostra hoje.

## 3. Bancada no Serviço (`/servico`)
- Visão "Bancada": colunas por etapa com cada OS como aparelho desenhado e etiqueta amarela de
  dias (vermelha quando passa do prazo). A lista atual continua (os E2E usam).

## Abordagens consideradas
Ordem 1 → 2 → 3 escolhida pelo usuário: 1 reaproveita o que existe e foi o pedido; 2 encanta
quem está de fora (cliente final); 3 muda o dia a dia da bancada.
Descartado: celebração após venda (anti-meta de gamificação) e 3D em outras telas.

## Restrições
As mesmas do redesign: tokens, CSS puro, `prefers-reduced-motion`, AA, telas de operação sem animação.
