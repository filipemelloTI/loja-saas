# Fornecedores — Fase B (Datafy, importação da planilha, comprar deste fornecedor) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** As listas chegam sozinhas pelo WhatsApp (Datafy), a planilha da POC entra na loja do cunhado e a matriz leva direto à compra.

**Architecture:** Rota `POST /api/datafy` (pública só ela) confere o HMAC-SHA256 do corpo, lê o payload no formato da API oficial da Meta, acha a loja por `lojas.datafy_phone_number_id`, casa o remetente com um fornecedor ativo da loja (telefone normalizado como na POC) e grava pela função `registrar_lista_recebida` (só `service_role`), que reusa a mesma gravação de `registrar_lista`. Importação: o Dono cola as abas copiadas da planilha (texto separado por tabulação); parser puro por nome de coluna. "Comprar deste fornecedor": link da linha da matriz para `/estoque/entrada` com os campos preenchidos.

**Spec:** §11 e "Datafy" no §13.1; POC `docs/codigo-prefiltro-whatsapp.js` e `docs/codigo-filtro-fornecedor.js`.

## Global Constraints

- **O robô só lê.** Nenhum envio de mensagem.
- **Só fornecedores cadastrados e ativos daquela loja**; qualquer outra mensagem é descartada **sem gravar conteúdo** (nem em log).
- Assinatura `x-datafy-signature-256` (`sha256=<hex>` do corpo cru com `DATAFY_WEBHOOK_SECRET`); sem segredo configurado ou assinatura errada → 401 e nada é lido.
- Loja identificada pelo `phone_number_id` cadastrado no painel da plataforma.
- Mesma mensagem (id) não entra duas vezes.
- Importação do DePara: só regras confirmadas (linhas "Pendente" ficam de fora).
- "Comprar deste fornecedor" só aparece com o módulo Estoque ligado.

## Review Focus

1. Assinatura errada ou ausente → 401, nada gravado.
2. Mensagem de número que não é fornecedor → 200, nada gravado.
3. Mesmo id de mensagem duas vezes → uma lista só.
4. Telefone do fornecedor com e sem o 9 extra → casa.
5. Grupo, mensagem enviada pela própria loja, mídia sem texto → ignorados.

### Task 1: Banco — `20261129090800_datafy.sql` + pgTAP
### Task 2: Webhook — `src/lib/datafy.ts` (assinatura, extração, casamento) + `src/app/api/datafy/route.ts` + `destino.ts`; Vitest
### Task 3: Painel — número da Datafy na loja
### Task 4: Importar planilha — `src/lib/listas/importar.ts` + `/fornecedores/importar`; Vitest
### Task 5: Comprar deste fornecedor — matriz → entrada preenchida
### Task 6: E2E, bateria, pegadinhas (variáveis de ambiente, URL do webhook na Datafy), PR
