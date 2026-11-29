# Redesign visual "Vitrine iluminada" — design

Aprovado pelo usuário em 2026-11-29. Só visual: regras de negócio, cálculos, banco e APIs ficam como estão.
Protótipo de referência: `vitrine-c3.html` (pasta de notas da sessão; copiar para `docs/superpowers/specs/` ao retomar).

## Por quê
Deixar o Gestow bonito a ponto de dar vontade de abrir e ficar olhando, sem perder velocidade no balcão.

## Metas / não-metas / anti-metas
- Meta: telas de **contemplação** com encanto (Início, Financeiro, Estoque em modo consulta).
- Meta: telas de **operação** (`/vendas/nova`, `/servico/nova`, `/estoque/entrada`) só com paleta e tipografia novas, sem animação, foco em teclado e leitor de código de barras.
- Não-meta: mudar fluxo, regra ou dado.
- Anti-meta: gamificação; número inventado; algo que fique lento em computador simples ou no celular; animação sem `prefers-reduced-motion`.

## Abordagens consideradas
- A · Pulso do dia (painel escuro, número gigante do dia, faixa de vendas por hora).
- B · Bancada (cada OS como aparelho em colunas por etapa).
- C · Vitrine (estoque por modelo, na cor real). **Escolhida**, evoluída para C3 a pedido do usuário ("cadê a magia"): menos complicada que a B, mais encantadora que a A.

## Decisões do usuário
1. Direção C3 "Vitrine iluminada".
2. Números do topo do Início são do **mês** (não do dia): entrou no mês, sobrou (+ %), vendas e OS entregues no mês. Dinheiro só para quem acessa o Financeiro; os outros veem contagens.
3. Um objeto 3D **só no Início**: o destaque do mês (modelo de aparelho que mais vendeu) girando num pedestal.
4. Nada de 3D nas outras telas; aparelhos desenhados (estáticos) onde informam; transições suaves só em telas de consulta.

## Início
- Topo: saudação + data; 3 números do mês, com contador que rola uma vez ao abrir.
- Vitrine escura (armário de vidro, luz de spot por modelo, reflexo na prateleira):
  - Palco à esquerda: celular 3D em CSS puro (fatias empilhadas + frente/costas), gira 16 s/volta, pausa no hover/foco; frente = tela de bloqueio com hora atual e nome da loja; costas = cor e câmera. Bolinhas com as cores em estoque trocam a cor. Abaixo: modelo, vendidos no mês, lucro (só quem vê Financeiro).
  - Sem venda de aparelho no mês: modelo com mais unidades em estoque. Sem aparelho: pedestal vazio com "Seu destaque aparece aqui".
  - Prateleiras: um nicho por modelo à venda, aparelhos desenhados na cor cadastrada, formato da câmera por marca (Apple / Samsung / Motorola / genérico). Parado há +30 dias (`DIAS_PARADO`): dessaturado com "poeira" + etiqueta âmbar com dias. Etiqueta verde para último/saindo bem.
  - Luz conforme a hora: manhã fria, tarde neutra, fim do dia âmbar.
- Abaixo: "Acabando no gancho" (itens em `repor()`, cartela com unidades restantes) e "Precisa de você" (avisos atuais de `carregarAvisosCom`, inclusive prontos).

## Outras telas
- Financeiro: números grandes do mês; "lucro por modelo" com os mesmos aparelhos desenhados lado a lado; resto limpo.
- Estoque (consulta): vitrine em tela cheia.
- Detalhe da OS: aparelho desenhado com o defeito marcado, na cor dele.
- Estados vazios: desenho pequeno + o que fazer.
- Transições: View Transitions do navegador; esmaecer 150 ms nas telas de consulta; aparelho da vitrine "voa" para o detalhe; operação instantânea; nada com reduzir movimento; navegador sem suporte troca direto.

## Restrições
- Só CSS para 3D e efeitos (sem WebGL/three.js, sem imagens). `-webkit-box-reflect` é enfeite: sem ele, nada quebra.
- Tokens em `globals.css` com par claro/escuro; documentos impressos mantêm tokens `folha`.
- WCAG AA, alvo 44 px, campo ≥ 16 px, foco visível.
- Cor do aparelho: tabela de nome de cor → hex; nome desconhecido = cinza neutro com o nome escrito.
- Dados novos são só leitura (destaque do mês, vendidos por modelo, cores em estoque); nada muda em regra.
- `DESIGN.md` atualizado com a nova direção.

## Fica para quem constrói
Fontes finais (protótipo usou Schibsted Grotesk), nomes de componentes, consulta exata do destaque, layout no celular (palco em cima, prateleira com rolagem lateral).

## Pronto quando
Antes/depois aprovados por tela; impeccable sem achados sérios; E2E/Vitest/pgTAP/tsc/lint/build verdes; PR aberto (depende do PR #15 e anteriores).
