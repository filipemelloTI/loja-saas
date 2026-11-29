import { expect, test, type Page } from '@playwright/test'
import { ADMIN_EMAIL, ADMIN_SENHA, PLANO_E2E } from './global-setup'
import { ROTULO_STATUS } from '../../src/lib/os-status'

/**
 * Estoque Fase A ponta a ponta, contra o Supabase local + `next dev`, sem stub:
 * Dono registra uma compra (fornecedor novo, peça nova e aparelho), vê saldo e custo médio,
 * dá saída por perda; o técnico consulta o estoque sem ver custo nem os botões de gravação.
 */

const SENHA = 'senha-forte-123'
const run = Date.now()
const emailDono = `dono.est.${run}@e2e.test`
const emailTecnico = `tecnico.est.${run}@e2e.test`
const nomePeca = `Tela E2E ${run}`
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

test('estoque ponta a ponta: compra, custo médio, saída e técnico sem custo', async ({ page }) => {
  test.setTimeout(180_000)
  let urlItem = ''

  await test.step('admin cria a loja e o Dono define a senha', async () => {
    await entrar(page, ADMIN_EMAIL, ADMIN_SENHA)
    await page.goto('/plataforma/lojas/nova')
    await hidratar(page)
    await page.getByLabel('Nome da loja').fill(`Loja Estoque ${run}`)
    const seletor = page.locator('#campo-planoId')
    const valorPlano = await seletor.locator('option', { hasText: PLANO_E2E }).first().getAttribute('value')
    expect(valorPlano, `plano "${PLANO_E2E}" na lista`).toBeTruthy()
    await seletor.selectOption(valorPlano!)
    await page.getByLabel('Nome do Dono').fill('Dona Estoque')
    await page.getByLabel('E-mail do Dono').fill(emailDono)
    await page.getByRole('button', { name: 'Criar loja' }).click()
    const link = await page.getByLabel('Link para definir senha').inputValue()
    await definirSenhaPeloLink(page, link, SENHA)
  })

  await test.step('compra com fornecedor novo, peça nova e aparelho', async () => {
    await page.goto('/estoque/entrada')
    await hidratar(page)
    await page.getByLabel(/Compra de fornecedor/).check()
    await page.getByRole('button', { name: 'Novo fornecedor' }).click()
    await page.getByLabel(/^Nome do fornecedor/).fill('Distribuidora E2E')
    await page.getByLabel(/^Telefone com DDD/).fill('(11) 98888-7777')
    await page.getByRole('button', { name: 'Salvar fornecedor' }).click()
    await expect(page.getByText('Fornecedor cadastrado.')).toBeVisible()

    await page.getByLabel(/^Nome do item novo/).fill(nomePeca)
    await page.getByLabel(/^Quantidade/).fill('3')
    await page.getByLabel(/^Custo por unidade/).fill('50,00')

    await page.getByRole('button', { name: '+ Aparelho' }).click()
    await page.getByLabel(/^Marca/).fill('Apple')
    await page.getByLabel(/^Modelo/).fill('iPhone 13')
    await page.getByLabel(/^IMEI/).fill(imei)
    await page.getByLabel(/^Custo \(R\$\)/).fill('2.000,00')
    await expect(page.getByText(/Total:\s*R\$\s2\.150,00/)).toBeVisible()

    await page.getByRole('button', { name: 'Registrar entrada' }).click()
    await expect(page).toHaveURL(/\/estoque$/)
  })

  await test.step('lista mostra saldo e custo médio; aparelho na aba Aparelhos', async () => {
    const linha = page.getByRole('row', { name: new RegExp(nomePeca) })
    await expect(linha).toContainText('3')
    await expect(linha).toContainText(/R\$\s50,00/)
    urlItem = (await linha.getByRole('link', { name: nomePeca }).getAttribute('href'))!

    await page.goto('/estoque?aba=aparelhos')
    await expect(page.getByRole('row', { name: /iPhone 13/ })).toContainText(imei)
  })

  await test.step('saída por perda baixa o saldo e entra no histórico', async () => {
    await page.goto(urlItem)
    await hidratar(page)
    await page.getByLabel(/^Quantidade/).fill('1')
    await page.getByRole('button', { name: 'Registrar saída' }).click()
    await expect(page.getByText('Saída registrada.')).toBeVisible()
    await expect(page.getByText(/Em estoque:\s*2/)).toBeVisible()
    await expect(page.getByRole('row', { name: /Perda ou defeito/ })).toContainText('−1')
  })

  await test.step('aviso na tela inicial quando o item chega ao mínimo', async () => {
    await page.goto('/')
    await expect(page.getByText('Nada pendente agora.', { exact: false })).toBeVisible()
    await page.goto(urlItem)
    await hidratar(page)
    await page.getByLabel(/^Estoque mínimo/).fill('2')
    await page.getByRole('button', { name: 'Salvar alterações' }).click()
    await expect(page.getByText('Alterações salvas.')).toBeVisible()
    await page.goto('/')
    const aviso = page.getByRole('list', { name: 'Avisos de hoje' }).getByRole('link', { name: /1 item chegou ao estoque mínimo/ })
    await expect(aviso).toHaveAttribute('href', '/estoque')
  })

  await test.step('Fase B: conserto do aparelho com peça do estoque soma o custo e baixa o saldo', async () => {
    await page.goto('/estoque?aba=aparelhos')
    await page.getByRole('row', { name: /iPhone 13/ }).getByRole('link', { name: /iPhone 13/ }).click()
    await expect(page).toHaveURL(/\/estoque\/aparelhos\/[0-9a-f-]{36}$/)
    const urlAparelho = page.url()
    await hidratar(page)
    await page.getByLabel(/^O que precisa ser feito/).fill('Trocar a tela antes de vender')
    await page.getByRole('button', { name: 'Abrir OS de conserto' }).click()
    await expect(page).toHaveURL(/\/servico\/[0-9a-f-]{36}$/)
    await expect(page.getByRole('link', { name: /aparelho do estoque/ })).toBeVisible()

    await hidratar(page)
    await page.getByLabel('Peça do estoque').selectOption({ label: `${nomePeca} (2 em estoque)` })
    await page.getByLabel('Preço cobrado (R$)').fill('0')
    await page.getByRole('button', { name: 'Lançar peça' }).click()
    await expect(page.getByText('Peça lançada. Ela sai do estoque na entrega.')).toBeVisible()
    await expect(page.getByRole('listitem').filter({ hasText: nomePeca }).getByText('Do estoque', { exact: true })).toBeVisible()
    await expect(page.getByText('Custo: o custo médio do estoque, na entrega.')).toBeVisible()

    for (const para of [ROTULO_STATUS.em_analise, ROTULO_STATUS.aprovado, ROTULO_STATUS.em_servico, ROTULO_STATUS.pronto]) {
      await page.getByRole('button', { name: para.rotulo, exact: true }).click()
      await expect(page.getByRole('heading', { level: 1 }).locator('..')).toContainText(para.rotulo)
    }
    await page.reload()
    await hidratar(page)
    await page.getByRole('button', { name: 'Entregar aparelho' }).click()
    await page.getByRole('button', { name: 'Confirmar entrega' }).click()
    await expect(page.getByRole('heading', { level: 1 }).locator('..')).toContainText(ROTULO_STATUS.entregue.rotulo)

    await page.goto(urlItem)
    await expect(page.getByText(/Em estoque:\s*1/)).toBeVisible()
    await expect(page.getByRole('row', { name: /Usada em OS/ })).toContainText('−1')
    await page.goto(urlAparelho)
    // 2.000 do aparelho + 50 da tela usada no conserto.
    await expect(page.getByText(/R\$\s2\.050,00/)).toBeVisible()
  })

  await test.step('técnico consulta o estoque sem custo e sem gravar', async () => {
    await page.goto('/configuracoes/usuarios')
    await hidratar(page)
    await page.getByLabel('Nome', { exact: true }).fill('Técnico Estoque')
    await page.getByLabel('E-mail', { exact: true }).fill(emailTecnico)
    await page.getByLabel('Perfil').selectOption('tecnico')
    await page.getByRole('button', { name: 'Cadastrar usuário' }).click()
    const link = await page.getByLabel('Link para definir senha').inputValue()
    await definirSenhaPeloLink(page, link, SENHA)

    await page.goto('/estoque')
    await expect(page.getByRole('row', { name: new RegExp(nomePeca) }).getByText('1', { exact: true }).first()).toBeVisible()
    await expect(page.getByText('Custo médio')).toHaveCount(0)
    await expect(page.getByText(/R\$\s50,00/)).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Registrar entrada' })).toHaveCount(0)

    await page.goto(urlItem)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(nomePeca)
    await expect(page.getByRole('button', { name: 'Registrar saída' })).toHaveCount(0)
  })
})
