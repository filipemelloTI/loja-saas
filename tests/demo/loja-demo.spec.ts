import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { ADMIN_EMAIL, ADMIN_SENHA, PLANO_E2E } from '../e2e/global-setup'

/**
 * Loja de demonstração (Supabase local) + prints das telas principais.
 * Credenciais de teste, só do banco local: dono.demo@vitrine.test / demo-vitrine-123.
 * Rodar de novo reaproveita a loja; só tira as fotos. Pasta das fotos: DEMO_FOTOS (padrão test-results/fotos).
 */
const EMAIL = 'dono.demo@vitrine.test'
const SENHA = 'demo-vitrine-123'
const LOJA = 'Assistência Exemplo'
const FOTOS = process.env.DEMO_FOTOS ?? 'test-results/fotos'
const ETAPA = process.env.DEMO_ETAPA ?? 'antes'

const APARELHOS: [marca: string, modelo: string, cor: string, gb: string, preco: string, custo: string][] = [
  ['Apple', 'iPhone 13', 'Meia-noite', '128 GB', '2900', '2100'],
  ['Apple', 'iPhone 13', 'Estelar', '128 GB', '2900', '2100'],
  ['Apple', 'iPhone 13', 'Azul', '128 GB', '2900', '2050'],
  ['Apple', 'iPhone 13', 'Rosa', '128 GB', '2900', '2100'],
  ['Apple', 'iPhone 13', 'Azul', '128 GB', '2900', '2100'],
  ['Apple', 'iPhone 13', 'Meia-noite', '128 GB', '2900', '2100'],
  ['Apple', 'iPhone 12', 'Preto', '64 GB', '2300', '1650'],
  ['Apple', 'iPhone 12', 'Branco', '64 GB', '2300', '1650'],
  ['Apple', 'iPhone 12', 'Verde', '64 GB', '2300', '1600'],
  ['Apple', 'iPhone 11', 'Preto', '64 GB', '1650', '1150'],
  ['Samsung', 'Galaxy S23', 'Preto', '256 GB', '3100', '2300'],
  ['Samsung', 'Galaxy S23', 'Creme', '256 GB', '3100', '2300'],
  ['Samsung', 'Galaxy S23', 'Lilás', '256 GB', '3100', '2300'],
  ['Motorola', 'Moto G84', 'Magenta', '256 GB', '1300', '900'],
  ['Motorola', 'Moto G84', 'Azul marinho', '256 GB', '1300', '900'],
]
const ACESSORIOS: [nome: string, qtd: string, custo: string][] = [
  ['Película 3D iPhone 13', '2', '8,00'],
  ['Capinha anti-impacto A54', '1', '12,00'],
  ['Carregador 20W', '9', '35,00'],
]
const imeiDe = (i: number) => `3567${String(i).padStart(11, '0')}`

function sql(comando: string) {
  execFileSync('docker', ['exec', 'supabase_db_loja-saas', 'psql', '-U', 'postgres', '-At', '-c', comando], { encoding: 'utf8' })
}

async function hidratar(page: Page) {
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(600)
}

async function entrar(page: Page, email: string, senha: string): Promise<boolean> {
  await page.context().clearCookies()
  await page.goto('/login')
  await hidratar(page)
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha').fill(senha)
  await page.getByRole('button', { name: 'Entrar' }).click()
  return page
    .waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15_000 })
    .then(() => true)
    .catch(() => false)
}

async function montarLoja(page: Page) {
  expect(await entrar(page, ADMIN_EMAIL, ADMIN_SENHA)).toBe(true)
  await page.goto('/plataforma/lojas/nova')
  await hidratar(page)
  await page.getByLabel('Nome da loja').fill(LOJA)
  const seletor = page.locator('#campo-planoId')
  await seletor.selectOption((await seletor.locator('option', { hasText: PLANO_E2E }).first().getAttribute('value'))!)
  await page.getByLabel('Nome do Dono').fill('Rafael Souza')
  await page.getByLabel('E-mail do Dono').fill(EMAIL)
  await page.getByRole('button', { name: 'Criar loja' }).click()
  await page.goto(await page.getByLabel('Link para definir senha').inputValue())
  await hidratar(page)
  await page.getByLabel('Nova senha').fill(SENHA)
  await page.getByLabel('Repita a senha').fill(SENHA)
  await page.getByRole('button', { name: 'Salvar senha' }).click()
  await expect(page).not.toHaveURL(/\/definir-senha/)

  for (const [nome, tel] of [
    ['Ana Paula Lima', '(13) 98888-1111'],
    ['Marcos Vieira', '(13) 98888-2222'],
  ]) {
    await page.goto('/clientes')
    await hidratar(page)
    await page.getByLabel(/^Nome/).fill(nome)
    await page.getByLabel(/^Telefone/).fill(tel)
    await page.getByRole('button', { name: 'Cadastrar cliente' }).click()
    await expect(page.getByText('Cliente cadastrado.')).toBeVisible()
  }

  // Entrada: acessórios na(s) primeira(s) linha(s), depois os aparelhos.
  await page.goto('/estoque/entrada')
  await hidratar(page)
  const linha = (n: number) => page.getByRole('listitem', { name: `Linha ${n}`, exact: true })
  for (let i = 0; i < ACESSORIOS.length; i++) {
    if (i > 0) await page.getByRole('button', { name: '+ Peça ou acessório' }).click()
    const [nome, qtd, custo] = ACESSORIOS[i]
    const l = linha(i + 1)
    await l.getByLabel(/^Item/).selectOption({ label: '+ Item novo' })
    await l.getByLabel(/^Nome do item novo/).fill(nome)
    await l.getByLabel(/^Tipo/).selectOption('acessorio')
    await l.getByLabel(/^Quantidade/).fill(qtd)
    await l.getByLabel(/^Custo por unidade/).fill(custo)
  }
  for (let i = 0; i < APARELHOS.length; i++) {
    await page.getByRole('button', { name: '+ Aparelho' }).click()
    const [marca, modelo, cor, gb, preco, custo] = APARELHOS[i]
    const l = linha(ACESSORIOS.length + i + 1)
    await l.getByLabel(/^Marca/).fill(marca)
    await l.getByLabel(/^Modelo/).fill(modelo)
    await l.getByLabel(/^Cor/).fill(cor)
    await l.getByLabel(/^Armazenamento/).fill(gb)
    await l.getByLabel(/^IMEI/).fill(imeiDe(i))
    await l.getByLabel(/^Custo \(R\$\)/).fill(`${custo},00`)
    await l.getByLabel(/^Preço de venda/).fill(`${preco},00`)
  }
  await page.getByRole('button', { name: 'Registrar entrada' }).click()
  await expect(page).toHaveURL(/\/estoque$/, { timeout: 60_000 })

  // Três iPhone 13 vendidos no mês (índices 0, 1 e 5) e um iPhone 12 (6).
  for (const i of [0, 1, 5, 6]) {
    await page.goto('/vendas/nova')
    await hidratar(page)
    const escolha = page.getByLabel('Do estoque')
    const valor = await escolha.locator('option', { hasText: imeiDe(i) }).first().getAttribute('value')
    await escolha.selectOption(valor!)
    await page.getByRole('button', { name: 'Incluir' }).click()
    await page.getByLabel('Buscar cliente').fill('Ana Paula')
    await page.getByRole('button', { name: 'Buscar', exact: true }).click()
    await page.getByRole('list', { name: 'Clientes encontrados' }).getByRole('button', { name: /Ana Paula/ }).click()
    await page.getByLabel(/^Valor \(R\$\)/).fill(`${APARELHOS[i][4]},00`)
    await page.getByRole('button', { name: 'Concluir venda' }).click()
    await expect(page).toHaveURL(/\/vendas\/[0-9a-f-]{36}$/, { timeout: 60_000 })
  }

  // Quatro OS abertas.
  for (const [marca, modelo, defeito] of [
    ['Apple', 'iPhone 14', 'Tela quebrada'],
    ['Samsung', 'Galaxy A54', 'Não liga'],
    ['Apple', 'iPhone 11', 'Bateria descarrega rápido'],
    ['Motorola', 'Moto G84', 'Tela quebrada'],
  ]) {
    await page.goto('/servico/nova')
    await hidratar(page)
    await page.getByLabel(/^Buscar cliente/).fill('Marcos')
    await page.getByRole('button', { name: 'Buscar', exact: true }).click()
    await page.getByRole('list', { name: 'Clientes encontrados' }).getByRole('button', { name: /Marcos/ }).click()
    await page.getByLabel(/^Marca/).fill(marca)
    await page.getByLabel(/^Modelo/).fill(modelo)
    await page.getByLabel(/^Defeito relatado/).fill(defeito)
    await page.getByRole('button', { name: 'Abrir OS' }).click()
    await expect(page).toHaveURL(/\/servico\/[0-9a-f-]{36}$/, { timeout: 60_000 })
  }

  // Só para a demonstração: alguns aparelhos "parados", estoque mínimo e etapas das OS.
  const loja = `(select id from lojas where nome = '${LOJA}')`
  sql(`update aparelhos set entrada_em = now() - interval '41 days' where loja_id = ${loja} and imei = '${imeiDe(2)}'`)
  sql(`update aparelhos set entrada_em = now() - interval '33 days' where loja_id = ${loja} and imei = '${imeiDe(8)}'`)
  sql(`update aparelhos set entrada_em = now() - interval '52 days' where loja_id = ${loja} and imei in ('${imeiDe(13)}','${imeiDe(14)}')`)
  sql(`update estoque_itens set estoque_minimo = case nome when 'Película 3D iPhone 13' then 10 when 'Capinha anti-impacto A54' then 5 else 3 end where loja_id = ${loja}`)
  sql(`update ordens_servico set status = 'pronto' where loja_id = ${loja} and numero in (select numero from ordens_servico where loja_id = ${loja} order by numero limit 2)`)
}

const TELAS: [nome: string, rota: string][] = [
  ['inicio', '/'],
  ['financeiro', '/financeiro'],
  ['estoque', '/estoque?aba=aparelhos'],
  ['nova-venda', '/vendas/nova'],
  ['abrir-os', '/servico/nova'],
  ['entrada', '/estoque/entrada'],
  ['servico', '/servico'],
]

test('loja de demonstração e fotos das telas', async ({ page }) => {
  if (!(await entrar(page, EMAIL, SENHA))) {
    await montarLoja(page)
    expect(await entrar(page, EMAIL, SENHA)).toBe(true)
  }
  mkdirSync(FOTOS, { recursive: true })
  if (process.env.DEMO_TEMA === 'dark') await page.emulateMedia({ colorScheme: 'dark' })
  if (process.env.DEMO_SO_FICHA) {
    // Vitrine interativa: escolhe um aparelho, vê a ficha e segue para "Vender este".
    await page.goto('/')
    await hidratar(page)
    await page.getByRole('button', { name: /Azul.*Mostrar no pedestal/ }).first().click()
    await page.waitForTimeout(1200)
    await page.screenshot({ path: `${FOTOS}/${ETAPA}-inicio-ficha-1280.png` })
    await page.getByRole('link', { name: 'Vender este' }).click()
    await expect(page.getByRole('list', { name: 'Itens da venda' })).toBeVisible()
    await page.waitForTimeout(800)
    await page.screenshot({ path: `${FOTOS}/${ETAPA}-vender-este-1280.png` })
    return
  }
  for (const largura of [1280, 400]) {
    await page.setViewportSize({ width: largura, height: largura > 500 ? 860 : 860 })
    for (const [nome, rota] of TELAS) {
      await page.goto(rota)
      await hidratar(page)
      await page.waitForTimeout(1200)
      await page.screenshot({ path: `${FOTOS}/${ETAPA}-${nome}-${largura}.png`, fullPage: largura < 500 })
    }
  }
})
