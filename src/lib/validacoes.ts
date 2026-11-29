import { z } from 'zod'
import { validarModulos } from './permissoes'
import type { Modulo } from './tipos'

const diasInteiro = z.number({ message: 'Informe um número' }).int('Use um número inteiro').min(0, 'Não pode ser negativo')
const inicial = z.number({ message: 'Informe um número' }).int('Use um número inteiro').min(1, 'Deve ser no mínimo 1')
const dinheiro = z.number({ message: 'Informe um valor' }).min(0, 'Não pode ser negativo')
const email = z.string().trim().min(1, 'Informe o e-mail').email('E-mail inválido')

/** Campo opcional de formulário: vazio ou só espaços vira `undefined`, antes de validar. */
const opcional = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), esquema.optional())
const textoOpcional = opcional(z.string().trim())

export const esquemaServico = z.object({
  nome: z.string().trim().min(1, 'Informe o nome').max(80, 'Máximo de 80 caracteres'),
  preco: dinheiro,
  custo: dinheiro,
  garantiaDias: diasInteiro.optional(),
})

const perfil = z.enum(['dono', 'tecnico', 'atendente'], { message: 'Perfil inválido' })
const comissao = z.number({ message: 'Informe um número' }).min(0, 'Mínimo 0%').max(100, 'Máximo 100%')
const SEM_COMISSAO_ATENDENTE = { message: 'Comissão não vale para atendente', path: ['comissao'] }

export const esquemaMembro = z
  .object({
    nome: z.string().trim().min(1, 'Informe o nome'),
    email,
    perfil,
    comissao: comissao.optional(),
  })
  .refine((m) => m.comissao === undefined || m.perfil === 'tecnico' || m.perfil === 'dono', SEM_COMISSAO_ATENDENTE)

/** Edição de um membro já cadastrado: `comissao: null` remove a comissão. */
export const esquemaEdicaoMembro = z
  .object({ perfil, ativo: z.boolean(), comissao: comissao.nullable() })
  .refine((m) => m.comissao === null || m.perfil !== 'atendente', SEM_COMISSAO_ATENDENTE)

export const esquemaConfigLoja = z.object({
  cnpj: z.string().optional(),
  endereco: z.string().optional(),
  telefone: z.string().optional(),
  textoTermos: z.string().optional(),
  garantiaServicoDias: diasInteiro,
  garantiaNovoDias: diasInteiro,
  garantiaSeminovoDias: diasInteiro,
  garantiaAcessorioDias: diasInteiro,
  orcamentoAlertaDias: diasInteiro,
  taxaAvaliacaoAtiva: z.boolean(),
  taxaAvaliacaoValor: dinheiro,
  osNumeroInicial: inicial,
  vendaNumeroInicial: inicial,
  formasPagamento: z.array(z.string()),
  donoGeraComissao: z.boolean(),
  tecnicoVePropriaComissao: z.boolean(),
})

export const esquemaNovaLoja = z
  .object({
    nomeLoja: z.string().trim().min(1, 'Informe o nome da loja'),
    nomeDono: z.string().trim().min(1, 'Informe o nome do dono'),
    emailDono: email,
    planoId: z.string().min(1, 'Escolha um plano'),
    modulos: z.array(z.enum(['servico', 'estoque', 'vendas', 'fornecedores', 'financeiro'])),
  })
  .superRefine((v, ctx) => {
    const r = validarModulos(v.modulos as Modulo[])
    if (!r.ok) ctx.addIssue({ code: 'custom', message: r.erro, path: ['modulos'] })
  })

/** Confere os dois dígitos verificadores; aceita com ou sem máscara. */
export function cpfValido(cpf: string): boolean {
  const d = cpf.replace(/\D/g, '')
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false
  const digito = (n: number) => {
    let soma = 0
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i)
    const resto = (soma * 10) % 11
    return resto === 10 ? 0 : resto
  }
  return digito(9) === Number(d[9]) && digito(10) === Number(d[10])
}

export const esquemaCliente = z.object({
  nome: z.string().trim().min(1, 'Informe o nome'),
  telefone: z.string().trim().min(1, 'Informe o telefone'),
  cpf: opcional(z.string().refine(cpfValido, 'CPF inválido')),
  email: opcional(email),
  endereco: textoOpcional,
  nascimento: opcional(z.iso.date('Data inválida')),
})

/** Mesmos valores do enum `public.tipo_aparelho` no banco (`relogio` sem acento). */
const aparelhoTipo = z.enum(['celular', 'tablet', 'relogio', 'notebook', 'outro'], { message: 'Escolha o tipo do aparelho' })

export const esquemaNovaOS = z
  .object({
    interna: z.boolean(),
    clienteId: z.string().trim().optional(),
    aparelhoTipo,
    marca: textoOpcional,
    modelo: textoOpcional,
    cor: textoOpcional,
    imei: textoOpcional,
    defeitoRelatado: z.string().trim().min(1, 'Descreva o defeito'),
    acessorios: z.array(z.string()).optional(),
    checklist: z
      .array(z.object({ nome: z.string().trim().min(1, 'Informe o nome do item'), marcado: z.boolean(), observacao: textoOpcional }))
      .optional(),
    observacao: textoOpcional,
    tecnicoId: opcional(z.string().trim()),
    previsaoEntrega: opcional(z.iso.date('Data inválida')),
    senhaAparelho: opcional(z.string()),
  })
  .superRefine((v, ctx) => {
    const temCliente = !!v.clienteId
    if (!v.interna && !temCliente) ctx.addIssue({ code: 'custom', message: 'Escolha o cliente', path: ['clienteId'] })
    if (v.interna && temCliente) ctx.addIssue({ code: 'custom', message: 'OS interna não tem cliente', path: ['clienteId'] })
  })

export const esquemaLaudo = z.object({
  laudo: z.string().trim().min(1, 'Escreva o laudo'),
})

export const esquemaItemOrcamento = z.object({
  descricao: z.string().trim().min(1, 'Descreva o item').max(120, 'Máximo de 120 caracteres'),
  quantidade: z.number({ message: 'Informe a quantidade' }).int('Use um número inteiro').min(1, 'Mínimo 1').max(999, 'Máximo 999'),
  precoUnitario: dinheiro,
  servicoId: opcional(z.string().uuid('Serviço inválido')),
})

export const esquemaPeca = z.object({
  descricao: z.string().trim().min(1, 'Descreva a peça').max(120, 'Máximo de 120 caracteres'),
  quantidade: z.number({ message: 'Informe a quantidade' }).int('Use um número inteiro').min(1, 'Mínimo 1').max(999, 'Máximo 999'),
  precoUnitario: dinheiro,
  /** Item do estoque de onde a peça sai (baixa na entrega). */
  itemId: z.string().uuid('Item inválido').optional(),
})

export const esquemaCustoPeca = z.object({ custoUnitario: dinheiro })

export const esquemaDesconto = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('nenhum') }),
  z.object({ tipo: z.literal('valor'), valor: dinheiro }),
  z.object({
    tipo: z.literal('percentual'),
    valor: z.number({ message: 'Informe um número' }).min(0, 'Mínimo 0%').max(100, 'Máximo 100%'),
  }),
])

export const esquemaPagamento = z
  .object({
    forma: z.string().trim().min(1, 'Escolha a forma de pagamento'),
    parcelas: z.number({ message: 'Informe as parcelas' }).int('Use um número inteiro').min(1, 'Mínimo 1').max(24, 'Máximo 24').optional(),
    valor: z.number({ message: 'Informe o valor' }).positive('O valor precisa ser maior que zero'),
  })
  .superRefine((p, ctx) => {
    if (p.forma === 'credito' && p.parcelas === undefined)
      ctx.addIssue({ code: 'custom', message: 'Informe em quantas parcelas', path: ['parcelas'] })
    if (p.forma !== 'credito' && p.parcelas !== undefined)
      ctx.addIssue({ code: 'custom', message: 'Parcelas só no crédito', path: ['parcelas'] })
  })

export const MEIOS_APROVACAO = ['balcao', 'telefone', 'whatsapp', 'outro'] as const

export const esquemaAprovacao = z.object({
  por: z.string().trim().min(1, 'Informe quem aprovou').max(80, 'Máximo de 80 caracteres'),
  meio: z.enum(MEIOS_APROVACAO, { message: 'Informe como o cliente aprovou' }),
})

// Estoque --------------------------------------------------------------------------
const quantidade = z.number({ message: 'Informe a quantidade' }).int('Use um número inteiro').min(1, 'Mínimo 1')
const minimo = z.number({ message: 'Informe um número' }).int('Use um número inteiro').min(0, 'Não pode ser negativo')

export const esquemaItemEstoque = z.object({
  tipo: z.enum(['peca', 'acessorio'], { message: 'Escolha peça ou acessório' }),
  nome: z.string().trim().min(1, 'Informe o nome').max(100, 'Máximo de 100 caracteres'),
  estoqueMinimo: minimo,
  precoVenda: dinheiro.optional(),
  ativo: z.boolean(),
})

export const SITUACOES_EDITAVEIS = ['em_preparacao', 'disponivel', 'reservado'] as const

export const esquemaAparelho = z.object({
  marca: z.string().trim().min(1, 'Informe a marca').max(40, 'Máximo de 40 caracteres'),
  modelo: z.string().trim().min(1, 'Informe o modelo').max(60, 'Máximo de 60 caracteres'),
  cor: textoOpcional,
  armazenamento: textoOpcional,
  condicao: z.enum(['novo', 'seminovo'], { message: 'Escolha novo ou seminovo' }),
  bateria: z.number().int('Use um número inteiro').min(0, 'Entre 0 e 100').max(100, 'Entre 0 e 100').optional(),
  imei: opcional(z.string().trim().regex(/^[0-9A-Za-z-]{6,20}$/, 'IMEI ou número de série inválido')),
  precoVenda: dinheiro.optional(),
  situacao: z.enum(SITUACOES_EDITAVEIS, { message: 'Situação inválida' }),
  observacao: textoOpcional,
})

const linhaItem = z.object({
  tipo: z.literal('item'),
  itemId: z.string().optional(),
  nome: textoOpcional,
  tipoItem: z.enum(['peca', 'acessorio']).optional(),
  quantidade,
  custo: dinheiro.optional(),
})
const linhaAparelho = esquemaAparelho.omit({ situacao: true, observacao: true }).extend({
  tipo: z.literal('aparelho'),
  situacao: z.enum(['em_preparacao', 'disponivel']),
  custo: dinheiro,
})

export const esquemaEntrada = z
  .object({
    motivo: z.enum(['compra', 'inventario', 'devolucao_cliente'], { message: 'Escolha o motivo' }),
    fornecedorId: textoOpcional,
    data: textoOpcional,
    formaPagamento: textoOpcional,
    observacao: textoOpcional,
    linhas: z.array(z.discriminatedUnion('tipo', [linhaItem, linhaAparelho])).min(1, 'Inclua ao menos um item na entrada.').max(50, 'No máximo 50 linhas por entrada.'),
  })
  .refine((e) => e.motivo !== 'compra' || !!e.fornecedorId, { message: 'Escolha o fornecedor da compra.', path: ['fornecedorId'] })
  .refine((e) => e.linhas.every((l) => l.tipo !== 'item' || l.itemId || l.nome), { message: 'Escolha o item ou dê um nome ao item novo.', path: ['linhas'] })
  .refine((e) => e.motivo === 'devolucao_cliente' || e.linhas.every((l) => l.custo !== undefined), { message: 'Informe o custo de cada item.', path: ['linhas'] })

export const esquemaSaida = z.object({
  motivo: z.enum(['perda', 'devolucao_fornecedor', 'ajuste'], { message: 'Escolha o motivo' }),
  quantidade,
  observacao: textoOpcional,
})

export const esquemaFornecedor = z.object({
  nome: z.string().trim().min(1, 'Informe o nome').max(80, 'Máximo de 80 caracteres'),
  telefones: z.array(z.string().regex(/^\d{10,13}$/, 'Telefone com DDD, só números')).max(5, 'No máximo 5 telefones'),
  ativo: z.boolean(),
})

// Vendas ---------------------------------------------------------------------------
const linhaVendaAparelho = z.object({ tipo: z.literal('aparelho'), aparelhoId: z.string().uuid('Aparelho inválido'), preco: dinheiro })
const linhaVendaItem = z.object({
  tipo: z.literal('item'),
  itemId: z.string().uuid('Item inválido'),
  quantidade: z.number({ message: 'Informe a quantidade' }).int('Use um número inteiro').min(1, 'Mínimo 1').max(999, 'Máximo 999'),
  preco: dinheiro,
})
const pagamentoVenda = z
  .object({
    forma: z.string().min(1, 'Escolha a forma de pagamento'),
    parcelas: z.number().int().min(1, 'Parcelas entre 1 e 24').max(24, 'Parcelas entre 1 e 24').optional(),
    valor: z.number({ message: 'Informe o valor' }).positive('O valor precisa ser maior que zero'),
  })
  .refine((p) => p.forma !== 'credito' || p.parcelas !== undefined, { message: 'Informe as parcelas do crédito', path: ['parcelas'] })

const centavos = (v: number) => Math.round(v * 100)

/** Aparelho do cliente recebido como parte do pagamento (spec 10.2). */
export const esquemaTroca = z.object({
  marca: z.string().trim().min(1, 'Informe a marca do aparelho da troca').max(40, 'Máximo de 40 caracteres'),
  modelo: z.string().trim().min(1, 'Informe o modelo do aparelho da troca').max(60, 'Máximo de 60 caracteres'),
  cor: textoOpcional,
  armazenamento: textoOpcional,
  imei: opcional(z.string().trim().regex(/^[0-9A-Za-z-]{6,20}$/, 'IMEI da troca inválido')),
  bateria: z.number().int('Use um número inteiro').min(0, 'Bateria entre 0 e 100').max(100, 'Bateria entre 0 e 100').optional(),
  estado: opcional(z.string().trim().max(500, 'Máximo de 500 caracteres')),
  situacao: z.enum(['em_preparacao', 'disponivel']),
  precoVenda: dinheiro.optional(),
  valor: z.number({ message: 'Informe o valor da avaliação' }).positive('Informe o valor da avaliação do aparelho da troca.'),
})

export const esquemaVenda = z
  .object({
    clienteId: z.string().uuid('Cliente inválido').optional(),
    troca: esquemaTroca.optional(),
    linhas: z
      .array(z.discriminatedUnion('tipo', [linhaVendaAparelho, linhaVendaItem]))
      .min(1, 'Inclua ao menos um item na venda.')
      .max(50, 'No máximo 50 itens por venda.'),
    desconto: dinheiro,
    pagamentos: z.array(pagamentoVenda).max(10, 'No máximo 10 formas de pagamento'),
    observacao: textoOpcional,
  })
  .refine((v) => !v.linhas.some((l) => l.tipo === 'aparelho') || !!v.clienteId, {
    message: 'Venda de aparelho precisa do cliente, por causa da garantia.',
    path: ['clienteId'],
  })
  .refine((v) => !v.troca || !!v.clienteId, {
    message: 'Troca precisa do cliente, por causa do termo de recebimento.',
    path: ['clienteId'],
  })
  .refine(
    (v) =>
      !v.troca ||
      centavos(v.troca.valor) <= v.linhas.reduce((s, l) => s + (l.tipo === 'item' ? l.quantidade : 1) * centavos(l.preco), 0) - centavos(v.desconto),
    { message: 'O valor da troca passa do total da venda.', path: ['troca'] },
  )
  .refine((v) => new Set(v.linhas.filter((l) => l.tipo === 'aparelho').map((l) => l.aparelhoId)).size === v.linhas.filter((l) => l.tipo === 'aparelho').length, {
    message: 'O mesmo aparelho está duas vezes na venda.',
    path: ['linhas'],
  })
  .refine((v) => centavos(v.desconto) <= v.linhas.reduce((s, l) => s + (l.tipo === 'item' ? l.quantidade : 1) * centavos(l.preco), 0), {
    message: 'O desconto precisa ficar entre zero e o subtotal.',
    path: ['desconto'],
  })
