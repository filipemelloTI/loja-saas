import { expect, test, type Page } from '@playwright/test'
import { ADMIN_EMAIL, ADMIN_SENHA, PLANO_E2E } from './global-setup'

/**
 * Fornecedores Fase A ponta a ponta, contra o Supabase local + `next dev`, sem stub:
 * Dono cadastra dois fornecedores, cola listas em formatos diferentes, junta os apelidos no DePara,
 * vê Melhor/Pior na matriz e, com a lista nova de um fornecedor, a variação de preço.
 */

const SENHA = 'senha-forte-123'
const run = Date.now()
const emailDono = `dono.forn.${run}@e2e.test`

const LISTA_TM_1 = `*ESIM AMERICANO*
♻️ IPHONE 15 PRO 128GB
◾️ PRETO R$8900
◾️ BRANCO R$8900`

const LISTA_RED = `⚫️ LACRADOS

⚫️ IPHONE 15 PRO
128GB LL/A
🔺PRETO 💰8700

📱 Kit diverso
valor 1.234 a combinar`

const LISTA_TM_2 = `*ESIM AMERICANO*
♻️ IPHONE 15 PRO 128GB
◾️ PRETO R$8600`

async function hidratar(page: Page) {
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(600)
}

async function entrar(page: Page, email: string, senha: string) {
  await page.context().clearCookies()
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha').fill(senha)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).not.toHaveURL(/\/login/)
}

async function definirSenhaPeloLink(page: Page, linkUI: string, senha: string) {
  const campoSenha = page.getByLabel('Nova senha')
  await page.goto(linkUI)
  await expect(campoSenha).toBeVisible()
  await page.waitForTimeout(500)
  await expect(campoSenha).toBeVisible()
  await campoSenha.fill(senha)
  await page.getByLabel('Repita a senha').fill(senha)
  await page.getByRole('button', { name: 'Salvar senha' }).click()
  await expect(page).not.toHaveURL(/\/definir-senha/)
}

async function colar(page: Page, fornecedor: string, texto: string) {
  await page.goto('/fornecedores/nova-lista')
  await hidratar(page)
  await page.getByLabel('Fornecedor', { exact: true }).selectOption({ label: fornecedor })
  await page.getByLabel('Lista de preços').fill(texto)
  await page.getByRole('button', { name: 'Ler e salvar lista' }).click()
  await expect(page.getByText(/^Lista lida:/)).toBeVisible()
}

test('fornecedores ponta a ponta: listas, DePara, matriz e variação', async ({ page }) => {
  test.setTimeout(240_000)

  await test.step('admin cria a loja e o Dono define a senha', async () => {
    await entrar(page, ADMIN_EMAIL, ADMIN_SENHA)
    await page.goto('/plataforma/lojas/nova')
    await hidratar(page)
    await page.getByLabel('Nome da loja').fill(`Loja Fornecedores ${run}`)
    const seletor = page.locator('#campo-planoId')
    const valorPlano = await seletor.locator('option', { hasText: PLANO_E2E }).first().getAttribute('value')
    await seletor.selectOption(valorPlano!)
    await page.getByLabel('Nome do Dono').fill('Dona Fornecedores')
    await page.getByLabel('E-mail do Dono').fill(emailDono)
    await page.getByRole('button', { name: 'Criar loja' }).click()
    await definirSenhaPeloLink(page, await page.getByLabel('Link para definir senha').inputValue(), SENHA)
  })

  await test.step('cadastra TM e RED', async () => {
    await page.goto('/fornecedores/cadastro')
    await hidratar(page)
    for (const nome of ['TM', 'RED']) {
      await page.locator('#forn-nome-novo').fill(nome)
      await page.getByRole('button', { name: 'Cadastrar', exact: true }).click()
      await expect(page.getByText('Fornecedor cadastrado.')).toBeVisible()
      await expect(page.locator('#forn-nome-novo')).toHaveValue('')
    }
  })

  await test.step('cola as listas: TM com 2 cores e RED com um trecho sem preço', async () => {
    await colar(page, 'TM', LISTA_TM_1)
    await expect(page.getByText('Lista lida: 2 preços.')).toBeVisible()
    await colar(page, 'RED', LISTA_RED)
    await expect(page.getByText(/Lista lida: 1 preço e 1 trecho sem preço/)).toBeVisible()
  })

  await test.step('DePara junta os dois apelidos e a matriz mostra Melhor/Pior', async () => {
    await page.goto('/fornecedores/depara')
    await hidratar(page)
    for (const texto of ['IPHONE 15 PRO 128GB', 'IPHONE 15 PRO 128GB LL/A']) {
      const pendentes = page.getByRole('list', { name: 'Modelos sem DePara' })
      const campo = pendentes.getByLabel(`Produto padronizado para ${texto}`, { exact: true })
      await campo.fill('iPhone 15 Pro 128GB')
      await campo.locator('xpath=ancestor::form').getByRole('button', { name: 'Salvar' }).click()
      // Salvo, o texto sai de "Sem nome padronizado" e vira regra.
      await expect(pendentes.getByLabel(`Produto padronizado para ${texto}`, { exact: true })).toHaveCount(0)
    }

    await page.goto('/fornecedores')
    const grupo = page.locator('section').filter({ has: page.getByRole('heading', { name: 'iPhone 15 Pro 128GB' }) })
    await expect(grupo.getByRole('row')).toHaveCount(4) // cabeçalho + 3 ofertas
    await expect(grupo.getByRole('row').nth(1)).toContainText('RED')
    await expect(grupo.getByRole('row').nth(1)).toContainText('Melhor')
    await expect(grupo.getByRole('row').nth(3)).toContainText('Pior')
  })

  await test.step('lista nova da TM substitui a anterior e mostra a variação', async () => {
    await colar(page, 'TM', LISTA_TM_2)
    await page.goto('/fornecedores')
    const grupo = page.locator('section').filter({ has: page.getByRole('heading', { name: 'iPhone 15 Pro 128GB' }) })
    await expect(grupo.getByRole('row')).toHaveCount(3) // cabeçalho + RED + TM (só a lista nova)
    await expect(grupo.getByRole('row', { name: /TM/ })).toContainText(/−R\$\s300,00/)

    await page.goto('/fornecedores/listas')
    await expect(page.locator('tbody').getByText('Substituída')).toBeVisible()
    await expect(page.getByText(/valor 1\.234 a combinar/)).toBeVisible()
  })
})
