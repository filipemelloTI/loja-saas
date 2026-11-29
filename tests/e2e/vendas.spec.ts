import { expect, test, type Page } from '@playwright/test'
import { ADMIN_EMAIL, ADMIN_SENHA, PLANO_E2E } from './global-setup'

/**
 * Vendas Fase A ponta a ponta, contra o Supabase local + `next dev`, sem stub:
 * Dono dá entrada de um aparelho e capinhas, vende os dois com desconto e Pix + crédito,
 * vê o lucro, o recibo com termo de garantia (sem custo) e o estoque baixado.
 */

const SENHA = 'senha-forte-123'
const run = Date.now()
const emailDono = `dono.ven.${run}@e2e.test`
const nomeCliente = `Cliente Venda ${run}`
const capinha = `Capinha ${run}`
const imei = `35${String(run).slice(-13)}`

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

test('vendas ponta a ponta: venda com desconto e pagamento combinado, lucro, recibo e baixa', async ({ page }) => {
  test.setTimeout(240_000)

  await test.step('admin cria a loja e o Dono define a senha', async () => {
    await entrar(page, ADMIN_EMAIL, ADMIN_SENHA)
    await page.goto('/plataforma/lojas/nova')
    await hidratar(page)
    await page.getByLabel('Nome da loja').fill(`Loja Vendas ${run}`)
    const seletor = page.locator('#campo-planoId')
    const valorPlano = await seletor.locator('option', { hasText: PLANO_E2E }).first().getAttribute('value')
    await seletor.selectOption(valorPlano!)
    await page.getByLabel('Nome do Dono').fill('Dona Vendas')
    await page.getByLabel('E-mail do Dono').fill(emailDono)
    await page.getByRole('button', { name: 'Criar loja' }).click()
    await definirSenhaPeloLink(page, await page.getByLabel('Link para definir senha').inputValue(), SENHA)
  })

  await test.step('cliente e estoque: 5 capinhas a 10 e um iPhone a 1.800', async () => {
    await page.goto('/clientes')
    await hidratar(page)
    await page.getByLabel(/^Nome/).fill(nomeCliente)
    await page.getByLabel(/^Telefone/).fill('(13) 97777-6666')
    await page.getByRole('button', { name: 'Cadastrar cliente' }).click()
    await expect(page.getByText('Cliente cadastrado.')).toBeVisible()

    await page.goto('/estoque/entrada')
    await hidratar(page)
    await page.getByLabel(/^Nome do item novo/).fill(capinha)
    await page.getByLabel(/^Tipo/).selectOption('acessorio')
    await page.getByLabel(/^Quantidade/).fill('5')
    await page.getByLabel(/^Custo por unidade/).fill('10,00')
    await page.getByRole('button', { name: '+ Aparelho' }).click()
    await page.getByLabel(/^Marca/).fill('Apple')
    await page.getByLabel(/^Modelo/).fill('iPhone 12')
    await page.getByLabel(/^IMEI/).fill(imei)
    await page.getByLabel(/^Custo \(R\$\)/).fill('1.800,00')
    await page.getByLabel(/^Preço de venda/).fill('2.500,00')
    await page.getByRole('button', { name: 'Registrar entrada' }).click()
    await expect(page).toHaveURL(/\/estoque$/)
  })

  await test.step('venda: aparelho + 2 capinhas, desconto, Pix + crédito 10x', async () => {
    await page.goto('/vendas/nova')
    await hidratar(page)
    const escolha = page.getByLabel('Do estoque')
    await escolha.selectOption({ label: `Apple · iPhone 12 · IMEI ${imei}` })
    await page.getByRole('button', { name: 'Incluir' }).click()
    await escolha.selectOption({ label: `${capinha} (5 em estoque)` })
    await page.getByRole('button', { name: 'Incluir' }).click()

    const itens = page.getByRole('list', { name: 'Itens da venda' })
    await expect(itens.getByLabel('Preço (R$)').first()).toHaveValue('2500,00')
    await itens.getByLabel('Qtd.').fill('2')
    await itens.getByLabel('Preço (R$)').nth(1).fill('30,00')
    await page.getByLabel(/^Desconto/).fill('60,00')

    // Sem cliente, a venda de aparelho é recusada.
    await page.getByLabel(/^Valor \(R\$\)/).fill('1000,00')
    await page.getByRole('button', { name: '+ Outra forma' }).click()
    await page.getByLabel('Forma 2').selectOption('credito')
    await page.getByLabel('Parcelas').fill('10')
    await expect(page.getByLabel(/^Valor \(R\$\)/).nth(1)).toHaveValue('1500,00')
    await page.getByRole('button', { name: 'Concluir venda' }).click()
    await expect(page.getByText('Venda de aparelho precisa do cliente, por causa da garantia.')).toBeVisible()

    await page.getByLabel('Buscar cliente').fill(nomeCliente)
    await page.getByRole('button', { name: 'Buscar', exact: true }).click()
    await page.getByRole('list', { name: 'Clientes encontrados' }).getByRole('button', { name: new RegExp(nomeCliente) }).click()
    await page.getByRole('button', { name: 'Concluir venda' }).click()
    await expect(page).toHaveURL(/\/vendas\/[0-9a-f-]{36}$/)
  })

  await test.step('detalhe: total, pagamento e lucro do Dono', async () => {
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Venda Nº')
    await expect(page.getByText('Crédito em 10x')).toBeVisible()
    const sobrou = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Quanto sobrou' }) })
    // 2.500 + 60 − 60 = 2.500; custo 1.800 + 2 × 10 = 1.820; lucro 680.
    await expect(sobrou).toContainText(/R\$\s2\.500,00/)
    await expect(sobrou).toContainText(/R\$\s680,00/)
    await expect(page.getByRole('link', { name: 'Avisar no WhatsApp' })).toHaveAttribute('href', /wa\.me\/5513977776666/)
  })

  await test.step('recibo com termo de garantia e sem custo', async () => {
    await page.getByRole('link', { name: 'Recibo A4' }).click()
    await expect(page.getByRole('heading', { name: /Recibo de venda/ })).toBeVisible()
    await expect(page.getByText('Termo de garantia')).toBeVisible()
    await expect(page.getByText(nomeCliente).first()).toBeVisible()
    // Só dentro da folha: o Next guarda a página anterior (com o lucro) escondida no DOM.
    const folha = page.locator('article')
    await expect(folha).toContainText(/R\$\s2\.500,00/)
    await expect(folha).not.toContainText(/1\.800|Custo|Lucro/)
  })

  await test.step('estoque baixado: aparelho saiu e sobraram 3 capinhas', async () => {
    await page.goto('/estoque?aba=aparelhos')
    await expect(page.getByText(imei)).toHaveCount(0)
    await page.goto('/estoque')
    await expect(page.getByRole('row', { name: new RegExp(capinha) }).getByText('3', { exact: true })).toBeVisible()
  })

  const imeiTroca = `86${String(run).slice(-13)}`
  await test.step('Fase B: venda com aparelho do cliente na troca e termo de recebimento', async () => {
    await page.goto('/vendas/nova')
    await hidratar(page)
    await page.getByLabel('Buscar cliente').fill(nomeCliente)
    await page.getByRole('button', { name: 'Buscar', exact: true }).click()
    await page.getByRole('list', { name: 'Clientes encontrados' }).getByRole('button', { name: new RegExp(nomeCliente) }).click()
    await page.getByLabel('Do estoque').selectOption({ label: `${capinha} (3 em estoque)` })
    await page.getByRole('button', { name: 'Incluir' }).click()
    await page.getByRole('list', { name: 'Itens da venda' }).getByLabel('Preço (R$)').fill('30,00')

    await page.getByLabel('Cliente vai dar um aparelho na troca').check()
    await page.getByLabel(/^Marca do aparelho da troca/).fill('Samsung')
    await page.getByLabel(/^Modelo do aparelho da troca/).fill('Galaxy A52')
    await page.getByLabel(/^IMEI/).fill(imeiTroca)
    await page.getByLabel(/^Estado do aparelho/).fill('Tela riscada')
    await page.getByLabel(/^Valor da avaliação/).fill('20,00')
    // O pagamento acompanha o que falta: 30 − 20.
    await expect(page.getByLabel(/^Valor \(R\$\)/)).toHaveValue('10,00')
    await page.getByRole('button', { name: 'Concluir venda' }).click()
    await expect(page).toHaveURL(/\/vendas\/[0-9a-f-]{36}$/)
    await expect(page.getByText('Aparelho na troca').first()).toBeVisible()

    await page.getByRole('link', { name: 'Termo de recebimento' }).click()
    const folha = page.locator('article')
    await expect(folha).toContainText('Termo de recebimento de aparelho')
    await expect(folha).toContainText('Galaxy A52')
    await expect(folha).toContainText('origem lícita')
    await page.goBack()
  })

  await test.step('Fase B: Dono cancela a venda e tudo volta', async () => {
    await hidratar(page)
    await page.getByLabel(/^Motivo do cancelamento/).fill('Cliente desistiu')
    await page.getByRole('button', { name: 'Cancelar venda' }).click()
    await page.getByRole('button', { name: 'Confirmar cancelamento' }).click()
    await expect(page.getByText(/Venda cancelada em/)).toBeVisible({ timeout: 60_000 })

    await page.goto('/estoque')
    await expect(page.getByRole('row', { name: new RegExp(capinha) }).getByText('3', { exact: true })).toBeVisible()
    await page.goto('/estoque?aba=aparelhos')
    await expect(page.getByText(imeiTroca)).toHaveCount(0)
    await page.goto('/vendas')
    await expect(page.locator('tbody').getByText('Cancelada', { exact: true })).toBeVisible()
  })
})
