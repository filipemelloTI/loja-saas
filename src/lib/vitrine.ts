import { parado, type Aparelho } from './estoque'
import type { LucroModelo } from './financeiro'

/**
 * Vitrine da tela inicial: aparelhos à venda agrupados por modelo, desenhados na cor cadastrada,
 * e o "destaque do mês" (o modelo que mais vendeu) girando no pedestal. Só leitura e cálculo:
 * nenhuma regra de estoque ou de venda muda aqui.
 */

const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/** Cor de vitrine de cada nome comum de cor de celular (nome já normalizado). */
const CORES: Record<string, string> = {
  preto: '#1f2329',
  'meia noite': '#1f2329',
  'preto espacial': '#2a2c30',
  grafite: '#3b3d42',
  cinza: '#7d8288',
  'cinza espacial': '#4b4f55',
  branco: '#f2f2ef',
  estelar: '#ece6dc',
  prata: '#dfe1e3',
  creme: '#ece6dc',
  azul: '#3d6fb6',
  'azul sierra': '#9bb5ce',
  'azul pacifico': '#2f4f64',
  'azul marinho': '#26344f',
  verde: '#c6d9c3',
  'verde alpino': '#56685a',
  'verde menta': '#cfe5d6',
  roxo: '#b9a6cf',
  'roxo profundo': '#5b4a66',
  lilas: '#b9a6cf',
  rosa: '#e7c9c3',
  vermelho: '#b3202c',
  'product red': '#b3202c',
  amarelo: '#f3dd7a',
  dourado: '#e6d2ad',
  magenta: '#7a2f4d',
  'titanio natural': '#b7ad9f',
  'titanio preto': '#3a3a3c',
  'titanio branco': '#e6e4df',
  'titanio azul': '#3f4a5c',
  'titanio deserto': '#c4a98a',
  laranja: '#e98a3c',
  bronze: '#a87a55',
}

/** Hex da cor do aparelho, ou null quando o nome não é conhecido (a tela usa um cinza e escreve o nome). */
export function corDoAparelho(nome: string | null): string | null {
  if (!nome) return null
  const n = normalizar(nome)
  return n ? (CORES[n] ?? null) : null
}

export type FormaCamera = 'apple' | 'samsung' | 'motorola' | 'generica'

export function formaCamera(marca: string): FormaCamera {
  const m = normalizar(marca)
  if (m.includes('apple') || m.includes('iphone')) return 'apple'
  if (m.includes('samsung') || m.includes('galaxy')) return 'samsung'
  if (m.includes('motorola') || m.includes('moto')) return 'motorola'
  return 'generica'
}

export type UnidadeVitrine = {
  id: string
  cor: string | null
  hex: string | null
  parado: boolean
  dias: number
  armazenamento: string | null
  condicao: 'novo' | 'seminovo'
  bateria: number | null
  /** Só os 4 últimos dígitos: a ficha da vitrine não expõe o IMEI inteiro. */
  imeiFinal: string | null
  preco: number | null
  /** Custo do aparelho: só vem preenchido para o Dono (o carregamento já esconde dos outros). */
  custo: number | null
}

export type NichoVitrine = {
  chave: string
  marca: string
  modelo: string
  armazenamentos: string[]
  precoMin: number | null
  unidades: UnidadeVitrine[]
  parados: number
  diasMaisParado: number
  camera: FormaCamera
}

const chaveDe = (marca: string, modelo: string) => normalizar(`${marca} ${modelo}`)

/** Aparelhos à venda (situação "disponível"), um nicho por marca + modelo, os mais numerosos primeiro. */
export function montarVitrine(aparelhos: Aparelho[], hoje: Date = new Date()): NichoVitrine[] {
  const nichos = new Map<string, NichoVitrine>()
  for (const a of aparelhos) {
    if (a.situacao !== 'disponivel') continue
    const chave = chaveDe(a.marca, a.modelo)
    const n =
      nichos.get(chave) ??
      ({ chave, marca: a.marca, modelo: a.modelo, armazenamentos: [], precoMin: null, unidades: [], parados: 0, diasMaisParado: 0, camera: formaCamera(a.marca) } satisfies NichoVitrine)
    const dias = Math.floor((hoje.getTime() - new Date(a.entradaEm).getTime()) / 86_400_000)
    const estaParado = parado(a, hoje)
    n.unidades.push({
      id: a.id,
      cor: a.cor,
      hex: corDoAparelho(a.cor),
      parado: estaParado,
      dias,
      armazenamento: a.armazenamento,
      condicao: a.condicao,
      bateria: a.bateria,
      imeiFinal: a.imei ? a.imei.slice(-4) : null,
      preco: a.precoVenda,
      custo: a.custo,
    })
    if (estaParado) {
      n.parados += 1
      n.diasMaisParado = Math.max(n.diasMaisParado, dias)
    }
    if (a.armazenamento && !n.armazenamentos.includes(a.armazenamento)) n.armazenamentos.push(a.armazenamento)
    if (a.precoVenda !== null) n.precoMin = n.precoMin === null ? a.precoVenda : Math.min(n.precoMin, a.precoVenda)
    nichos.set(chave, n)
  }
  return [...nichos.values()].sort((x, y) => y.unidades.length - x.unidades.length || x.modelo.localeCompare(y.modelo, 'pt-BR'))
}

export type Destaque = {
  marca: string
  modelo: string
  /** Vendidos no mês; null quando quem vê não tem acesso às vendas ou nada foi vendido. */
  vendidos: number | null
  lucro: number | null
  cores: { nome: string; hex: string | null }[]
}

function coresDo(nicho: NichoVitrine | undefined): Destaque['cores'] {
  const vistas = new Map<string, Destaque['cores'][number]>()
  for (const u of nicho?.unidades ?? []) {
    if (!u.cor?.trim()) continue
    const k = normalizar(u.cor)
    if (!vistas.has(k)) vistas.set(k, { nome: u.cor.trim(), hex: u.hex })
  }
  return [...vistas.values()]
}

/** O modelo que mais vendeu no mês (desempate: lucro); sem venda, o que tem mais unidades à venda. */
export function escolherDestaque(nichos: NichoVitrine[], vendidosNoMes: LucroModelo[] | null): Destaque | null {
  const top = [...(vendidosNoMes ?? [])].sort((a, b) => b.quantidade - a.quantidade || b.lucro - a.lucro)[0]
  if (top && top.quantidade > 0) {
    const nicho = nichos.find((n) => n.chave === normalizar(top.modelo))
    const [marca, ...resto] = top.modelo.split(' ')
    return {
      marca: nicho?.marca ?? marca,
      modelo: nicho?.modelo ?? resto.join(' '),
      vendidos: top.quantidade,
      lucro: top.lucro,
      cores: coresDo(nicho),
    }
  }
  const nicho = nichos[0]
  if (!nicho) return null
  return { marca: nicho.marca, modelo: nicho.modelo, vendidos: null, lucro: null, cores: coresDo(nicho) }
}

export type Luz = 'manha' | 'tarde' | 'fim'

/** A luz da vitrine acompanha o expediente: fria de manhã, neutra à tarde, âmbar no fim do dia. */
export function luzDaHora(hora: number): Luz {
  if (hora < 11) return 'manha'
  if (hora >= 17) return 'fim'
  return 'tarde'
}
