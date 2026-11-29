import { expect, test, type Page } from '@playwright/test'
import { ADMIN_EMAIL, ADMIN_SENHA, PLANO_E2E } from './global-setup'

/**
 * Financeiro Fase A ponta a ponta, contra o Supabase local + `next dev`, sem stub:
 * uma venda e uma despesa no mês; o resumo mostra o que entrou, o custo e quanto sobrou.
 */

const SENHA = 'senha-forte-123'
const run = Date.now()
const emailDono = `dono.fin.${run}@e2e.test`
const capinha = `Capinha Fin ${run}`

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

test('financeiro ponta a ponta: venda e despesa no resumo do mês', async ({ page }) => {
  test.setTimeout(240_000)

  await test.step('admin cria a loja e o Dono define a senha', async () => {
    await entrar(page, ADMIN_EMAIL, ADMIN_SENHA)
    await page.goto('/plataforma/lojas/nova')
    await hidratar(page)
    await page.getByLabel('Nome da loja').fill(`Loja Financeiro ${run}`)
    const seletor = page.locator('#campo-planoId')
    const valorPlano = await seletor.locator('option', { hasText: PLANO_E2E }).first().getAttribute('value')
    await seletor.selectOption(valorPlano!)
    await page.getByLabel('Nome do Dono').fill('Dona Financeiro')
    await page.getByLabel('E-mail do Dono').fill(emailDono)
    await page.getByRole('button', { name: 'Criar loja' }).click()
    await definirSenhaPeloLink(page, await page.getByLabel('Link para definir senha').inputValue(), SENHA)
  })

  await test.step('mês vazio: nada entrou', async () => {
    await page.goto('/financeiro')
    await expect(page.getByText('Nada entrou neste mês.')).toBeVisible()
  })

  await test.step('estoque e uma venda de R$ 50 (custo R$ 10)', async () => {
    await page.goto('/estoque/entrada')
    await hidratar(page)
    await page.getByLabel(/^Nome do item novo/).fill(capinha)
    await page.getByLabel(/^Quantidade/).fill('2')
    await page.getByLabel(/^Custo por unidade/).fill('10,00')
    await page.getByRole('button', { name: 'Registrar entrada' }).click()
    await expect(page).toHaveURL(/\/estoque$/)

    await page.goto('/vendas/nova')
    await hidratar(page)
    await page.getByLabel('Do estoque').selectOption({ label: `${capinha} (2 em estoque)` })
    await page.getByRole('button', { name: 'Incluir' }).click()
    await page.getByRole('list', { name: 'Itens da venda' }).getByLabel('Preço (R$)').fill('50,00')
    await page.getByRole('button', { name: 'Concluir venda' }).click()
    await expect(page).toHaveURL(/\/vendas\/[0-9a-f-]{36}$/)
  })

  await test.step('despesa de R$ 30', async () => {
    await page.goto('/financeiro/despesas')
    await hidratar(page)
    await page.getByLabel(/^Descrição/).fill('Internet')
    await page.getByLabel(/^Tipo/).selectOption('variavel')
    await page.getByLabel(/^Valor/).fill('30,00')
    await page.getByRole('button', { name: 'Lançar', exact: true }).click()
    await expect(page.getByText('Despesa lançada.')).toBeVisible()
    await expect(page.locator('tbody').getByText('Internet')).toBeVisible()
  })

  await test.step('resumo: entrou 50, custou 10 + 30, sobrou 10 (20%)', async () => {
    await page.goto('/financeiro')
    const sobrou = page.getByRole('region', { name: 'Quanto sobrou' })
    await expect(sobrou).toContainText(/R\$\s10,00/)
    await expect(sobrou).toContainText('20% do que entrou')
    await expect(page.locator('tbody').getByText(/R\$\s40,00/)).toBeVisible() // lucro da venda
  })
})
