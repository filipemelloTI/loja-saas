# Loja SaaS — Guia de publicação

Como colocar a plataforma no ar (Supabase na nuvem + Netlify) e criar a primeira loja
de verdade. O produto é white-label: o cliente (o cunhado) só vê o WhatsApp e o painel
da loja; ele não sabe nem precisa saber da infraestrutura.

Todos os módulos da spec têm a primeira fase pronta e testada ponta a ponta localmente
(`npm run test:e2e`): Configurações, Clientes, Serviço, Estoque, Vendas, Fornecedores,
Financeiro e os avisos da tela inicial.

---

## Lançamento dos módulos (checklist)

A fundação já está no ar (passos 1–8 abaixo, feitos uma vez). Para liberar os módulos:

1. **Merge dos PRs na ordem** em que foram empilhados (cada um aponta para o anterior e
   passa a apontar para o `main` sozinho quando o anterior entra).
2. **Banco**: na pasta `loja-saas`, `npx supabase db push --remote` e escolher **Yes**.
   Rodar de novo até aparecer "Remote database is up to date".
3. **Netlify**: conferir `NEXT_PUBLIC_SITE_URL` (sem ela o link de acompanhamento do
   cliente fica de fora) e esperar o deploy do `main` terminar.
4. **Loja**: no painel da plataforma, conferir que a loja tem os módulos ligados
   (Serviço, Estoque, Vendas, Fornecedores, Financeiro). Vendas exige Estoque.
5. **Segurança**: trocar a senha do banco (Project Settings → Database) se ela já apareceu
   em histórico de terminal, chat ou print.
6. **Teste geral** no site publicado, com o perfil Dono e com um técnico/atendente.

### Listas dos fornecedores pelo WhatsApp (Datafy)

Uma vez por loja que usa o módulo Fornecedores:

1. **Netlify**: criar a variável `DATAFY_WEBHOOK_SECRET` com um texto longo e aleatório
   (ex.: gerado por um gerenciador de senhas) e fazer novo deploy. Se a Datafy pedir
   verificação do webhook por token, criar também `DATAFY_VERIFY_TOKEN`.
2. **Datafy**: no número da loja, apontar o webhook para `https://<seu-site>/api/datafy` e
   usar **o mesmo segredo** do passo 1 para a assinatura (`x-datafy-signature-256`).
3. **Painel da plataforma** → a loja → "Listas de fornecedores pelo WhatsApp": colar o
   **phone number ID** que a Datafy mostra para o número.
4. **Na loja** (Dono): cadastrar os fornecedores com os **telefones de WhatsApp** de onde as
   listas saem (ou importar a planilha antiga em Fornecedores → Importar planilha).
5. Pedir a um fornecedor que mande a lista; ela aparece em Fornecedores → Listas e erros e
   na matriz em segundos.

Regras que valem sempre: só mensagens de **fornecedores cadastrados e ativos** são lidas;
qualquer outra conversa é descartada **sem gravar nada**; o sistema **nunca envia** mensagem.

---

## O que foi feito na publicação da fundação (passos do Filipe)

Estes passos usam **suas** contas e senhas. O executor (Claude) **não** cria conta, não
digita senha e não publica no seu lugar — ele te guia. Faça nesta ordem:

1. **Criar o projeto no Supabase** (nuvem), região **São Paulo (`sa-east-1`)**. Guarde a
   **senha do banco**.
2. **Conectar o repositório ao Netlify** (New site → import do Git) — framework Next.js.
3. No seu computador, **ligar o projeto local ao da nuvem e subir o banco**:
   `npx supabase link` e `npx supabase db push --remote`.
4. No Netlify, cadastrar as **três variáveis de ambiente** (abaixo).
5. No Supabase, em **Authentication**: pôr a **URL do site** e as **URLs de redirecionamento**
   iguais ao domínio do Netlify, e **desligar o cadastro público** (só convite via admin).
6. Criar o **admin da plataforma em produção**: seu usuário no Supabase Auth + uma linha em
   `admins_plataforma` (SQL no painel).
7. Criar o **plano Completo** em produção (SQL no painel) — sem ele o seletor de plano fica
   vazio e não dá para criar loja.
8. Entrar no site publicado, **criar a loja do cunhado** (plano Completo), gerar o link do
   Dono e **conferir o login no celular** dele.

O detalhe de cada passo está abaixo. Onde aparecer **[conta sua]**, é um passo que só você
faz.

---

## Passo a passo

### 1. Projeto no Supabase (nuvem) — [conta sua]

1. Entre em <https://supabase.com> → **New project**.
2. Região: **South America (São Paulo) — `sa-east-1`** (mais perto, menos latência).
3. Defina e **guarde a senha do banco** (vai precisar no `supabase link`).
4. Espere o projeto subir. Em **Project Settings → API**, anote:
   - **Project URL** (ex.: `https://xxxx.supabase.co`) → vira `NEXT_PUBLIC_SUPABASE_URL`.
   - **anon / public key** → vira `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
   - **service_role key** (em *Project API keys*, botão *Reveal*) → vira
     `SUPABASE_SERVICE_ROLE_KEY`. **Segredo**: nunca vai para o navegador nem para o Git.

### 2. Conectar ao Netlify — [conta sua]

1. <https://app.netlify.com> → **Add new site → Import an existing project** → seu Git.
2. Framework: **Next.js** (o Netlify detecta sozinho). Build: `npm run build`.
3. Pode concluir o primeiro deploy; ele vai falhar/ficar incompleto até as variáveis do
   passo 4 existirem — normal.
4. Anote o **domínio** que o Netlify deu (ex.: `https://sua-loja.netlify.app`). É ele que
   vai nas URLs de Auth (passo 5).

### 3. Subir o banco para a nuvem

No seu computador, na pasta do projeto:

```bash
npx supabase login          # [conta sua] abre o navegador para autorizar o CLI
npx supabase link --project-ref <ref-do-projeto>   # pede a senha do banco (passo 1)
npx supabase db push --remote   # aplica na NUVEM todas as migrações de supabase/migrations (sem --remote vai para o banco local)
```

O `<ref-do-projeto>` é o pedaço do Project URL (`https://<ref>.supabase.co`).
O `db push` **não** roda o `seed.sql` (ele é só para desenvolvimento local): em produção
os dados — admin, planos, lojas — são criados pelos passos 6, 7 e 8.

### 4. Variáveis de ambiente no Netlify — [conta sua]

**Site settings → Environment variables** → adicione as quatro:

| Nome | Valor | Observação |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL do passo 1 | público |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon/public key | público |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role key | **segredo** — marque como sensível |
| `NEXT_PUBLIC_SITE_URL` | endereço do site, ex.: `https://seu-site.netlify.app` (sem barra no fim) | público — sem ela, os links de definir senha e de acompanhamento da OS não são gerados |

Depois de salvar, **refaça o deploy** (Deploys → Trigger deploy → Deploy site) para o build
pegar as variáveis.

### 5. Autenticação no Supabase — [conta sua]

Em **Authentication → URL Configuration**:

- **Site URL**: o domínio do Netlify (passo 2), ex.: `https://sua-loja.netlify.app`.
- **Redirect URLs**: adicione o mesmo domínio (e, se usar, `https://.../definir-senha`).

Em **Authentication → Providers → Email** (ou *Sign In / Up*):

- **Desligue o cadastro público** (*Enable signups* **off**). Ninguém se cadastra sozinho;
  todo usuário entra por convite — o admin cria a loja/o Dono, o Dono cria a equipe, e cada
  um recebe o **link de definir senha**.
- Confirmação de e-mail pode ficar ligada; como os usuários são criados pela service role
  com `email_confirm: true`, eles já entram direto pelo link.

### 6. Admin da plataforma em produção — [conta sua]

1. **Authentication → Users → Add user**: crie o **seu** usuário (e-mail + senha). Copie o
   **UUID** dele (coluna *UID*).
2. **SQL Editor** → rode (troque o UUID):

   ```sql
   insert into public.admins_plataforma (user_id)
   values ('<uuid-do-seu-usuario>');
   ```

3. Entre no site publicado com esse e-mail/senha. Você deve cair direto em **/plataforma**
   (o painel). Se cair em outra tela, confira se o UUID da linha bate com o do usuário.

### 7. Plano Completo em produção — [conta sua]

O `db push` **não** roda o `seed.sql`, então em produção a tabela `planos` nasce vazia e o
seletor de plano da tela "Nova loja" fica sem opção. Crie o plano Completo uma vez, no
**SQL Editor** do Supabase:

```sql
insert into public.planos (nome, modulos, limite_usuarios)
values ('Completo', '{servico,estoque,vendas,fornecedores,financeiro}', 5);
```

Pode criar outros planos depois pela própria tela (**Planos**, no painel) ou repetindo o
`insert` com outro nome/limite/módulos.

### 8. Loja do cunhado — [conta sua]

1. No painel, **Nova loja**: nome da loja, plano **Completo**, nome e e-mail do Dono (o
   cunhado). Confirme os módulos (o plano Completo já marca todos).
2. Ao criar, aparece o **link de definir senha**. Copie e mande para o cunhado **pelo
   WhatsApp**. O link vale ~1 hora e só funciona uma vez.
3. No celular, o cunhado abre o link, define a senha e já entra na loja. Confira com ele que
   o menu aparece (Início, Serviço, Clientes, Estoque, Vendas, Fornecedores, Financeiro,
   Configurações) e que ele consegue abrir **Configurações**.
4. Se o link vencer, gere outro: painel → a loja → **Senha do Dono → Gerar novo link**.

Pronto. A partir daí o cunhado administra a própria equipe em **Configurações → Usuários**.

---

## Pegadinhas (sintoma → causa → solução)

Tudo que mordeu durante a montagem. Formato do projeto: **sintoma → causa → solução**.

### Next.js 16

| Sintoma | Causa | Solução |
|---|---|---|
| Página depende da sessão mas o build reclama de dados dinâmicos / tudo tenta ser estático | Next 16 com **Cache Components** (`cacheComponents: true`) prerenderiza por padrão | Pôr o que lê a sessão atrás de `<Suspense>` com um esqueleto; o conteúdo dinâmico é *server-streamed* (é o que já está feito no shell da loja e nos painéis) |
| `middleware.ts` não roda / não é reconhecido | No Next 16 o *middleware* foi renomeado para **`proxy`** | Arquivo `src/proxy.ts` exportando `proxy()` e `config.matcher` |
| Erro de "config precisa ser estático" no matcher do proxy | O Next exige que `config.matcher` seja literal; e o regex precisa escapar os pontos | Manter o padrão em `src/lib/matcher.ts` (testado) e repetir **idêntico** no `proxy.ts`; escapar `\\.` em `favicon\\.ico`, `manifest\\.webmanifest` e nas extensões de imagem |
| Em produção o usuário loga e a URL fica em `/` em vez de `/plataforma` | *Server Action* faz `redirect('/')` e o proxy redireciona `/`→`/plataforma`; o roteador do cliente mostra a URL antiga, mas **renderiza o destino certo** | Comportamento do Next, não é bug da app: o conteúdo é o do destino. No e2e a asserção é pelo conteúdo da tela, não pela URL |

### Supabase (local e CLI)

| Sintoma | Causa | Solução |
|---|---|---|
| `db push --remote` diz "Remote migration versions not found in local migrations directory" e sugere `migration repair --status reverted …` | Comando rodado na **pasta errada** (ex.: `master-iphone`), que não tem as migrações do Gestow | **Não rodar o `migration repair`** (marcaria tudo como desfeito em produção). Entrar em `loja-saas` (`cd`) e rodar de novo |
| `db push --remote` falha em "Initialising login role…" com **502 Bad gateway** | Falha momentânea da API do Supabase, ou outro `db push` parado numa pergunta em outra aba | Fechar (Ctrl+C) o `db push` que ficou pendurado, esperar 1–2 min e rodar de novo; conferir status.supabase.com |
| Depois de `supabase db reset` os usuários somem e só sobra o admin | O `reset` recria o banco e roda **só** `seed.sql`; usuários criados à mão pela tela se perdem | Em dev, contar só com o que está no `seed.sql` (`admin@local.test` / `admin123`). Os testes e2e **semeiam o que precisam** pela service role (`tests/e2e/global-setup.ts`), não dependem de usuário criado à mão |
| `db push` diz **"Local database is up to date"** e a nuvem continua sem as tabelas (cadastro de cliente dá erro em produção) | No **CLI 3.x** o `db push` sem opção vai para o banco **local** (`Target: local stack (127.0.0.1:54322)`) | Para a nuvem: `npx supabase db push --remote`. Conferir com `npx supabase migration list --remote`: toda linha precisa ter número na coluna **Remote** |
| `supabase link` / `db push` pede chave e a antiga não serve | O **CLI 3.x** mudou: autentica por `supabase login` (access token) e o `link` pede a **senha do banco**, não a chave da API | `npx supabase login` primeiro; no `link`, usar a **senha do banco** definida ao criar o projeto. As chaves `anon`/`service_role` são só para a aplicação (variáveis do Netlify), não para o `link` |
| Em produção o seletor de plano em "Nova loja" nasce **vazio** e não dá para criar loja | O único `insert into planos` fora dos testes está no `seed.sql`, que **não** roda no `db push` | Criar o plano Completo por SQL no painel (passo 7) antes de criar a loja; admin e lojas também são criados à mão (passos 6 e 8), não automaticamente |

### Criação de loja

| Sintoma | Causa | Solução |
|---|---|---|
| No detalhe da loja, **"Senha do Dono: A loja não tem Dono ativo"** logo após criar | A criação tem 3 etapas (criar loja → criar usuário do Dono no Auth → gravar o vínculo `membros`); se a 3ª falha (engasgo transitório de rede entre a função serverless e o Supabase), o rollback pode não completar e sobra uma **loja órfã**: existe, com o usuário do Dono criado, mas sem a linha em `membros` | Conferir no banco (`membros` da loja vazio, usuário do Dono existe no Auth). Consertar gravando o membro que faltou (`insert into membros (loja_id, user_id, nome, perfil) values (…, …, …, 'dono')` com a service role) e gerar novo link; **ou** apagar a loja órfã (sem membros nada trava o cascade) e recriar. Recriar costuma ir limpo — a falha é transitória, não um defeito |

### UI / navegador

| Sintoma | Causa | Solução |
|---|---|---|
| Campos de um formulário desabilitado continuam clicáveis/editáveis | Só o `<fieldset disabled>` desabilita de verdade os filhos; aplicar `.disabled` num pai **não** cascateia | Usar `<fieldset disabled={somenteLeitura}>` em volta dos campos (é o que o modo suporte e os formulários de Configurações fazem) |
| Botão **Copiar** do link não copia (no painel de pré-visualização) | `navigator.clipboard` é bloqueado em iframes/pré-visualização sem permissão | A `CaixaLink` trata o erro: se o clipboard falhar, ela **seleciona o texto** do campo para o usuário copiar na mão (Ctrl+C). No navegador normal (produção) o Copiar funciona |

### Testes end-to-end (Playwright, contra o `next dev`)

| Sintoma | Causa | Solução |
|---|---|---|
| O formulário envia como **GET com os campos na URL** e nada acontece | Clicou no *submit* antes da **hidratação**; sem o React montado, o `onSubmit`/`preventDefault` não existe e o navegador faz o submit nativo | Esperar a hidratação antes de clicar (`networkidle` + folga). Em formulários com `<select>`/checkbox controlados, só mexer **depois** de hidratar, senão o React redefine o estado inicial |
| A página não hidrata; chunks `/_next/...` bloqueados | O `next dev` bloqueia recursos de dev vindos de **outra origem**; apontar o teste para `127.0.0.1` conta como cross-origin | Usar **`localhost`** como host do servidor de teste (é o que o `playwright.config.ts` faz), ou liberar `allowedDevOrigins` no `next.config` |
| A tela de **definir senha** aparece e some; o campo some antes de preencher | Em dev o React (Strict Mode) roda o efeito **duas vezes** e a 2ª chamada consome o token de **uso único**, caindo em "link inválido" | Em produção (sem Strict Mode) o link funciona de primeira. No e2e, se a tela não estabiliza, o teste **gera um link fresco** pela service role e repete |
| `next dev` responde **500 "Jest worker"** numa porta | Servidor de dev com cache velho travado | Subir um `next dev` novo em **outra porta** e apontar o `baseURL`/`webServer` do Playwright para ela (o config usa a porta `3100` por padrão) |
| `getByRole('region', { name: 'Quanto sobrou' })` não acha o bloco | O `Cartao` é uma `<section>` **sem nome acessível**, então não vira "region" | Localizar pela seção que contém o título: `page.locator('section').filter({ has: page.getByRole('heading', { name: '…' }) })` |
| Teste de banco (pgTAP) que passava começa a falhar depois de rodar o e2e ou de testar na mão | O teste **conta linhas do banco inteiro** (`count(*)` fora da sessão de um usuário) e pega dados reais deixados pelo e2e | Todo `count`/`update` feito como servidor no teste filtra pela loja ou OS **criada no próprio teste** |

### Pendências da spec (taxa de avaliação, comissão do técnico, garantia e serviço no Financeiro)

| Sintoma | Causa | Solução |
|---|---|---|
| "Falta receber a taxa de avaliação (R$ X) antes de devolver." | A loja ligou a taxa em Configurações → Vendas e OS; OS recusada cobra a taxa como total | Registrar o pagamento da taxa no bloco Pagamento e devolver. Para não cobrar, desligar a taxa |
| Técnico não vê "Sua comissão" no Início | Opção "técnico vê a própria comissão" desligada em Configurações, ou o perfil não é técnico | Ligar a opção; o cartão mostra só os números dele (o técnico continua sem acesso ao Financeiro) |
| OS de garantia some da lista de lucro | O custo dela foi somado na OS original do mesmo mês (spec 8.7), com a marcação "Inclui o custo da garantia" | Esperado. Se a original é de outro mês, a garantia aparece sozinha com "Garantia da OS nº X" |
| "Lucro por serviço" não bate com o lucro de uma OS | Rateio: o lucro da OS é dividido entre os itens do orçamento aprovado na proporção do preço; itens avulsos vão para "Fora do catálogo"; OS interna/garantia (sem orçamento) não entra | Esperado; é uma divisão, não um custo por serviço |

### Financeiro — Fase A (resumo, despesas, comissões)

| Sintoma | Causa | Solução |
|---|---|---|
| O "sobrou" não bate com o caixa | É por competência: OS conta na entrega, venda na data da venda, compras não viram custo até o item ser vendido/usado | Esperado. As compras do mês aparecem à parte no cartão "Custou" |
| Venda cancelada continua no mês | — | Não continua: venda cancelada sai do resumo e do lucro |
| OS entregue tarde da noite cai no mês errado | Datas são do fuso de São Paulo (UTC−3) | Esperado que conte no dia de Brasília; o teste de banco cobre 23h30 do último dia |
| Técnico não aparece em Comissões | Só aparece quem já teve comissão (OS entregue com técnico e % de comissão em Configurações → Usuários) | Configurar a % do técnico; comissão é congelada na entrega da OS |
| "O pagamento passa do saldo de comissão" | Pagamento maior que o devido acumulado menos o já pago | Pagar no máximo o saldo mostrado |
| Lucro por serviço do catálogo não aparece | Fora desta fase: uma OS com vários serviços precisa de regra de rateio | Fase B do Financeiro |

### Fornecedores — Fase B (Datafy, importação, comprar)

| Sintoma | Causa | Solução |
|---|---|---|
| Fornecedor mandou a lista e nada apareceu | Telefone dele não está no cadastro (ou está inativo), ou a loja não tem o phone number ID no painel | Conferir o telefone em Fornecedores → Cadastro e o número no painel da plataforma. Mensagem de número desconhecido é descartada sem registro, de propósito |
| A Datafy mostra erro 401 no webhook | `DATAFY_WEBHOOK_SECRET` do Netlify diferente do segredo cadastrado na Datafy, ou variável sem deploy novo | Usar o mesmo texto nos dois lados e fazer novo deploy |
| Lista chegou duas vezes na Datafy, mas só uma aparece | Mesma mensagem (mesmo id) é gravada uma vez só | Esperado |
| Fornecedor com e sem o 9 no número | O WhatsApp às vezes manda o celular sem o 9 extra | Já tratado: a comparação ignora o 9 extra |
| Importar planilha: "Copie a aba … com a linha de cabeçalho" | Faltou copiar a primeira linha (Telefone, Nome, Ativo / Texto encontrado, Produto padronizado, Status) | Selecionar desde o cabeçalho e colar de novo |
| Regras "Pendente" da planilha não entraram | Só regras confirmadas são importadas | Confirmar no DePara do sistema |
| Botão "Comprar" não aparece na matriz | Loja sem o módulo Estoque | Ligar Estoque no painel |

### Fornecedores — Fase A (listas coladas, DePara, matriz)

| Sintoma | Causa | Solução |
|---|---|---|
| O mesmo iPhone aparece em dois grupos na matriz | Cada fornecedor escreve o modelo de um jeito ("15 PRO 128GB", "IPHONE 15 PRO 128GB LL/A") | Em DePara, dar o mesmo nome padronizado aos dois textos; a matriz junta na hora, sem colar de novo |
| Um trecho da lista não virou preço | O parser só reconhece preço com 💰 ou R$; número solto ("1.234") vira "trecho não lido" | Ver em Listas e erros (texto original guardado). Se for formato novo frequente, registrar exemplo para ajustar o parser |
| Linha com cor vazia | O fornecedor não informou cor naquele bloco | Esperado: cor nunca é adivinhada. Confira na lista original |
| Região vazia | Nem o bloco nem o cabeçalho da seção dizem a região | Esperado (não se adivinha). Região de cabeçalho como "*ESIM AMERICANO*" vale para os blocos seguintes |
| Fornecedor some do "Colar lista" | Fornecedor marcado como inativo | Reativar em Fornecedores → Cadastro |
| Teste pgTAP falha com "duplicate key" em `ids` depois do e2e | O teste procurou um registro pelo nome no banco inteiro (o e2e cria outro com o mesmo nome em outra loja) | Toda busca do teste filtra pela loja criada no próprio teste |

### Vendas — Fase B (troca e cancelamento)

| Sintoma | Causa | Solução |
|---|---|---|
| "O valor da troca passa do total da venda." | A loja não devolve diferença em dinheiro pela troca | Incluir mais itens na venda ou baixar o valor da avaliação |
| "Troca precisa do cliente, por causa do termo de recebimento." | O termo é no nome do cliente | Buscar ou cadastrar o cliente antes |
| Aparelho da troca não aparece para vender | Entrou "Em preparação" (padrão) | Mudar para Disponível na ficha do aparelho, ou abrir a OS de conserto |
| "O aparelho recebido na troca já saiu do estoque." ao cancelar | O aparelho da troca já foi vendido ou baixado | Cancelar/ajustar primeiro a venda desse aparelho; só depois cancelar esta |
| Venda cancelada, mas o cliente não recebeu o dinheiro | O cancelamento só mexe no estoque e no lucro | Devolver o pagamento por fora (Pix, dinheiro, estorno do cartão) |

### Vendas — Fase A (venda, baixa, pagamento, recibo)

| Sintoma | Causa | Solução |
|---|---|---|
| Menu não mostra "Vendas" | A loja ou o plano não têm o módulo `vendas` (e Vendas exige Estoque) | Ligar Estoque e Vendas no plano e na loja pelo painel da plataforma |
| Aparelho não aparece na lista da nova venda | Só entram aparelhos Disponíveis ou Reservados; "Em preparação" não vende | Mudar a situação na ficha do aparelho (Estoque) ou terminar a OS de conserto |
| "Venda de aparelho precisa do cliente, por causa da garantia." | Aparelho sai com garantia no nome do cliente | Buscar ou cadastrar o cliente antes de concluir |
| "Os pagamentos somam R$ X, mas o total é R$ Y." / "Falta receber" | A soma das formas não fecha o total | Ajustar os valores; com uma forma só, o valor acompanha o total sozinho até ser editado |
| "Esta forma de pagamento não está ativa na loja." | A forma foi desligada em Configurações | Religar em Configurações → Vendas e OS, ou usar outra forma |
| A mensagem de WhatsApp da venda termina em "Detalhes:" vazio | A venda não tem link público (só a OS tem); `{link}` fica em branco | Editar o texto de "Venda concluída" em Configurações → Mensagens e tirar o `{link}` |
| Venda registrada errada | — | O Dono cancela pela página da venda (Fase B): os itens voltam ao estoque |

### Estoque — Fase B (peça da OS do estoque, conserto do aparelho)

| Sintoma | Causa | Solução |
|---|---|---|
| Entrega da OS recusada: "Falta <item> no estoque: há N, a OS usa M." | A peça do estoque só baixa na entrega e o saldo não cobre | Dar entrada da peça (compra ou inventário) e entregar de novo. Nada foi baixado na tentativa |
| Dono não consegue digitar o custo de uma peça "Do estoque" | O custo dela é o custo médio do estoque, gravado na entrega | Esperado. Para custo manual, lance a peça "Digitar à mão" |
| Opção "Do estoque" não aparece no bloco Peças | Loja sem o módulo Estoque, ou OS encerrada | Esperado (o Serviço funciona sem Estoque, spec 13.1) |
| "Este aparelho já tem uma OS de conserto aberta (nº X)." | Uma OS de conserto por vez para cada aparelho | Terminar (entregar ou devolver) a OS aberta primeiro |
| E2E e telas locais muito lentos (login 8 s, proxy 5 s), falhas por tempo em pontos aleatórios | Máquina virtual do Docker com pouca memória (1,86 GB) dividida entre Supabase local e outros contêineres (ex.: n8n do master-iphone) | Parar contêineres que não estão em uso ou aumentar a memória do Docker Desktop (Settings → Resources) e rodar de novo |

### Estoque — Fase A (cadastro, entradas, saídas)

| Sintoma | Causa | Solução |
|---|---|---|
| Menu não mostra "Estoque" ou `/estoque` volta para o início | A loja não tem o módulo `estoque` (o plano ou a loja foram criados sem ele) | No painel da plataforma, ligar Estoque no plano e na loja. Em teste local: `update lojas set modulos = array_append(modulos, 'estoque') where ...` |
| "Só o Dono registra entrada e saída de estoque." para técnico/atendente | Regra desta fase: entrada e saída mexem em custo | Esperado. Venda e peça da OS (fases seguintes) darão baixa pelos outros perfis |
| Alterar a quantidade direto na tabela dá erro "A quantidade muda só por entrada ou saída de estoque." | Trava de propósito: saldo e histórico nunca divergem | Corrigir contagem com "Registrar entrada → Inventário" (sobra) ou saída "Ajuste" (falta) |
| "Já existe um aparelho com o IMEI … no estoque." | O mesmo IMEI já está em estoque (disponível, reservado ou em preparação) | Conferir o aparelho existente; depois de vendido ou baixado, o IMEI pode entrar de novo |
| Item novo com nome parecido "não aparece" e o saldo somou em outro | Nomes são comparados sem diferença de maiúsculas e espaços nas pontas: "Tela X" e " tela x " são o mesmo item | Esperado; para itens diferentes, use nomes diferentes (ex.: incluir modelo) |
| E2E do Serviço falha às vezes na entrega ("Pronto" em vez de "Entregue") ao rodar os 3 testes juntos | `next dev` lento compilando rotas na primeira visita; a ação de entrega passa dos 20 s de espera | Rodar de novo, ou o arquivo sozinho; com o servidor já aquecido passa |

### Fase D do Serviço (documentos, fotos, assinatura)

| Sintoma | Causa | Solução |
|---|---|---|
| Fotos e assinaturas não sobem em produção ("Não foi possível salvar") | As migrações da Fase D (bucket `os_arquivos` e tabelas `os_fotos` / `os_assinaturas`) não foram aplicadas na nuvem | `npx supabase db push --remote` depois do merge, escolhendo **Yes** na confirmação |
| Foto do celular passa do limite de 2 MB do bucket | Câmera gera 4 MB ou mais | A tela reduz no próprio aparelho (lado maior 1600 px, JPEG 80%) antes de enviar; não mexer no limite do bucket |
| A assinatura salva some depois de 1 hora numa página aberta | O endereço da imagem é **assinado e temporário** (bucket privado) | Recarregar a página gera um endereço novo; é o esperado |
| Ao imprimir o cupom de 80 mm, sai em folha A4 com margem grande | A impressora/driver ignora o `@page` da página | Escolher a impressora térmica e o papel de 80 mm na janela de impressão; desativar "cabeçalhos e rodapés" do navegador |
| Depois de `TaskStop`/fechar o terminal, `next dev` novo diz **EADDRINUSE :3100**, ou o e2e mostra "This page couldn't load" | O processo `node` do Next continuou vivo segurando a porta; rodar `npm run build` por cima estraga os arquivos que ele serve | Encerrar o processo dono da porta (`Get-NetTCPConnection -LocalPort 3100` → `Stop-Process`) **antes** do build e do e2e |

### Fase C do Serviço (link do cliente, WhatsApp, garantia)

| Sintoma | Causa | Solução |
|---|---|---|
| Em produção a página da OS dá "This page couldn't load" | `NEXT_PUBLIC_SITE_URL` não configurada; a montagem de links falha de propósito sem ela (para não gerar link com domínio forjado) | Configurar a variável no Netlify (passo 4). Desde a Fase C a página não cai mais: o cartão "Avisar cliente" só avisa que o link não está disponível |
| Mudança de CSS (token novo) não aparece no `next dev`, ou a página diz que uma função exportada "is not a function" | `next dev` aberto há muito tempo, com cache velho, parou de recarregar | Encerrar o `next dev` e subir de novo (o Next não deixa dois na mesma pasta). Para conferir sem mexer nele: `npm run build` e `npx next start -p 3102` |
| Teste no navegador "acha" blocos de outra página (ex.: Orçamento numa OS de garantia) | Depois de navegar, o Next guarda a página anterior **escondida** no DOM | Conferir pelo que está visível (captura de tela) ou procurar dentro do conteúdo da página atual |
| Folha impressa (termo) sai com texto claro em papel branco | Componente usou os tokens normais, que no tema escuro são claros | Documento impresso usa os tokens `folha` / `sobre-folha`, que são claros nos dois temas |

### Fase B do Serviço (orçamento, peças, pagamento, entrega)

| Sintoma | Causa | Solução |
|---|---|---|
| `db push` recusa as migrações ("inserted before the last migration") | Uma migração foi aplicada com número **maior** que outras criadas depois dela | Nunca criar migração com número menor que a última aplicada. Se já aconteceu no local, **renumerar as seguintes** para depois dela (foi o que se fez com `090700`/`090800`), em vez de resetar o banco |
| Depois de trocar de branch, `npm test` falha com "Cannot find module 'vite-tsconfig-paths'" | Uma branch removeu o pacote da `node_modules`; a outra ainda o usa | Rodar `npm install` sempre que trocar de branch |
| Atendente consegue ler o lucro/custo da OS pela API, mesmo a tela escondendo | O valor estava numa **coluna** de uma tabela que todos os perfis leem; esconder na tela não protege | Valor só do Dono vai para **tabela própria** com RLS `meu_perfil() = 'dono'` (`os_pecas_custo`, `os_fechamento`), no padrão de `servicos_custo` |
| Gatilho que "libera" gravação quando uma variável de sessão está ligada não protege nada | `set_config`/`set local` pode ser chamado por **qualquer** usuário logado | Liberar por **quem roda**: função `security definer` (roda como servidor) + gatilho que barra só `current_user in ('authenticated','anon')` |
| Usuário de uma loja consegue pendurar item no orçamento de outra loja | O filho estava ligado ao pai por um vínculo **simples** (`orcamento_id`); a RLS confere só o `loja_id` do próprio filho | Vínculo **composto** `(pai_id, loja_id) → pai (id, loja_id)`: o filho só se liga a pai da mesma loja |
| Formulário de um bloco não reflete o dado novo depois de salvar (ex.: valor do pagamento não vem preenchido quando a OS fica pronta) | O estado inicial do `useState` só é lido na **primeira** montagem; o `refresh()` traz dados novos mas o componente não reinicia | Dar ao bloco uma `key` com o que deve reiniciá-lo (versão do orçamento, status da OS, custo da peça) |
| Na nuvem, a tela de OS dá erro ao abrir orçamento, peças ou pagamento | As migrações da Fase B (`20261126*`) ainda **não subiram** para o Supabase da nuvem | Depois do merge: `npx supabase link --project-ref <ref>` e `npx supabase db push --remote` (passo 3). Conferir com `select table_name from information_schema.tables where table_name like 'os_%'` |

---

## Senha do aparelho — o que a cifra protege, e o que NÃO protege

A senha do aparelho que o cliente deixa na loja é guardada cifrada em `os_senha_aparelho.senha_cifrada` (`pgp_sym_encrypt` com chave derivada do Supabase Vault), lida só pela função `senha_aparelho(os uuid)` e apagada automaticamente quando a OS é encerrada (`entregue` ou `devolvido`). Nada disso aparece na tela até o Dono ou o técnico clicar em "Mostrar senha".

**O que a cifra protege:**

- **Vazamento de backup/dump do banco** — sem a chave do Vault, o dump só tem bytes cifrados.
- **Outra loja** — a RLS esconde a linha, e mesmo com a linha em mãos a função `senha_aparelho` confere a loja da sessão.
- **Atendente** — a função `senha_aparelho` devolve `null` para quem não é Dono nem técnico.
- **Admin em suporte (`em_suporte()`)** — mesma recusa; confirmado por teste pgTAP.
- **`service_role` (a chave usada no servidor Netlify e nos scripts admin)** — a função `chave_senha_aparelho()` tem `EXECUTE` revogado inclusive do `service_role`; o `revoke` na tabela `os_senha_aparelho` fecha o caminho direto. Ou seja, nem o próprio backend lê a senha do aparelho.

**O que a cifra NÃO protege (e você, o Filipe, precisa saber):**

1. **Superusuário do Postgres.** Pelo editor SQL do Supabase (que roda como `postgres`), você lê a chave do Vault e a tabela `os_senha_aparelho`. Isso é desenho: superusuário manda no banco. O balcão fica protegido do usuário interno (atendente) e do suporte; não do dono do projeto Supabase.
2. **Sem rotação de chave.** A chave é gerada uma vez na primeira migração. Se vazar a chave do Vault, a troca exige regerar a chave e reescrever a cifra de todas as OS abertas — não há script pronto. Mitigação natural: OS encerrada apaga a senha, então o buraco se fecha com a conclusão dos reparos.
3. **Perda em restore sem a chave-raiz do Vault.** Um restore sem a mesma chave-raiz deixa as senhas cifradas ilegíveis. O pior caso é o lojista pedir a senha ao cliente de novo nas OS abertas.

Antes do merge em produção, confirme no painel do Supabase hospedado (SQL Editor, logado como `postgres`):

```sql
-- authenticated e anon não devem ter USAGE no schema vault
select nspname, has_schema_privilege('authenticated', nspname, 'USAGE') as authenticated,
                 has_schema_privilege('anon',           nspname, 'USAGE') as anon
from pg_namespace where nspname = 'vault';
-- Esperado: authenticated=false, anon=false.
```

Se qualquer um der `true`, pare o merge e chame pelo canal de suporte do Supabase antes de prosseguir.

---

## Rodar os testes (referência)

```bash
npm test             # unidades (vitest) — regras puras
npx supabase test db # RLS e triggers (pgTAP), com o Supabase local no ar
npm run test:e2e     # ponta a ponta (Playwright) — sobe o next dev sozinho na 3100
npm run build        # confere o build de produção
```

O e2e precisa do **Supabase local no ar** (`npx supabase start`) e do `.env.local` com a
`SUPABASE_SERVICE_ROLE_KEY` (o `global-setup` usa para semear admin e plano). Se os
navegadores do Playwright não estiverem instalados: `npx playwright install chromium`.
