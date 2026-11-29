/**
 * Leitura de listas de preço de fornecedores (spec §11), portada da POC master-iphone
 * (`docs/codigo-dividir-blocos.js` + `docs/codigo-code-node.js`), sem IA:
 *
 * 1. Divide o texto em blocos (linha em branco ou emoji de cabeçalho de produto).
 * 2. Em cada bloco, o cabeçalho vira o modelo e as linhas seguintes viram cor + preço.
 *    Preço sozinho numa linha vale para as cores das linhas seguintes (e para as pendentes antes dele).
 * 3. Condição (Lacrado/Seminovo/CPO) e região vêm do bloco ou da seção em que ele está.
 *
 * Regra da loja: a cor muda o preço — cor nunca é descartada nem adivinhada. Bloco com preço
 * e sem nada extraído vira erro, com o texto original.
 */

export type Condicao = 'Lacrado' | 'Seminovo' | 'CPO'

export type ItemLista = {
  modeloTexto: string
  cor: string
  preco: number
  regiao: string
  condicao: Condicao
  bateria: number | null
  categoria: 'iphone' | 'outro'
  textoOriginal: string
}

export type ErroLista = { texto: string; motivo: string }

export type ResultadoLista = { itens: ItemLista[]; erros: ErroLista[] }

// Emojis que sempre abrem um bloco novo (cabeçalho de produto).
const EMOJI_SEMPRE = /^(?:📱|♻️?|🖊️?|🔘|📦|🆕|✅|❗|🔥|💎|🏷️?|📲|🍎|🎯|📌|💥)/u
// Emojis que só abrem bloco quando vêm com nome de produto (senão são marcador de cor).
const EMOJI_CONDICIONAL = /^(?:⚫️?|🔴)/u
const NOME_PRODUTO = /IPHONE|IPAD|MACBOOK|MAC\s*MINI|AIRPOD|AIR\s*POD|PENCIL|MAGIC|AIRTAG|AIR\s*TAG|ULTRA|SERIE|WATCH|ANEL|OURA|APPLE|DUO|S\d{1,2}\s|SE\d/i
// Marcadores de linha de cor.
const MARCADOR_COR = /^(?:🔺|◾️?|🔹|🔸|▪️?|●|○|■|□|•|→|➡️?|▶️?|►)/u
const TEM_PRECO_BLOCO = /💰|R\$\s*\d|\d[.,]?\d{3}/u
const PRECO = /(?:💰|R\$)\s*([\d.,]+)/u
const PRECO_GLOBAL = /(?:💰|R\$)\s*[\d.,]+/gu

function limparModelo(s: string): string {
  return s
    .replace(/🔋\s*\**\s*\d+\s*%\**\s*(PARA CIMA)?/giu, '')
    .replace(/[^\p{L}\p{N}\s/+.-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Região normalizada a partir de siglas, nomes e bandeiras. Vazio quando não aparece. */
export function regiaoDe(texto: string): string {
  const u = texto.toUpperCase()
  if (/AMERICAN|LL\/A|🇺🇸|EUA|USA|\bUS\b/u.test(u)) return 'Americano'
  if (/JAP[OÔ]N|J\/A|🇯🇵/u.test(u)) return 'Japonês'
  if (/INDIAN|🇮🇳/u.test(u)) return 'Indiano'
  if (/DUBAI|AH\/A|🇦🇪|EMIRAD/u.test(u)) return 'Dubai'
  if (/ANATEL|🇧🇷|BRASIL|NACIONAL/u.test(u)) return 'Anatel'
  if (/CHINA|🇨🇳|CH\/A/u.test(u)) return 'China'
  if (/KOREA|🇰🇷|KH\/A/u.test(u)) return 'Coreia'
  if (/EUROPE|EU\/A|🇪🇺/u.test(u)) return 'Europa'
  return ''
}

/** Preço escrito de vários jeitos ("7,000.00", "8.700", "8700", "8.700,50") em reais inteiros. */
export function lerPreco(s: string): number {
  const semCentavos = String(s).replace(/[.,]\d{2}$/, '')
  return Number(semCentavos.replace(/[.,]/g, '')) || 0
}

/** Cor da linha, sem emojis e sem palavras que não são cor. Vazio quando a "cor" é, na verdade, o modelo. */
export function limparCor(cor: string, modelo: string): string {
  let c = String(cor || '')
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
  c = c
    .replace(
      /\b(COM|UNIDADE|UNIDADES|PACK|KIT|PARES?|UN|PCS?|CAIXA|ATIVADO|CPO|LACRADO|SEMINOVO|GRADE|CHIP|F[IÍ]SICO|VIRTUAL|E.?SIM|PARA CIMA|AMERICANO|JAPONESE?S?|INDIANO|DUBAI|ANATEL|NACIONAL|GERACAO|GERAÇÃO|MENSAGEM)\b/giu,
      '',
    )
    .replace(/\b\d+\s*%/g, '')
    .replace(/\s+/g, ' ')
    .trim()

  const modeloNorm = modelo
    .toUpperCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (c.length > 5 && modeloNorm.includes(c)) return ''
  if (c.length > 5 && modeloNorm.length > 5 && c.includes(modeloNorm)) return ''
  if (c.length > 5) {
    const palavras = c.split(/\s+/)
    const doModelo = new Set(modeloNorm.split(/\s+/))
    if (palavras.filter((p) => doModelo.has(p)).length / palavras.length >= 0.7) return ''
  }
  if (/^\d+$/.test(c)) return ''
  return c
}

type Bloco = { bloco: string; secao: Condicao; regiaoSecao: string; modelo: string }

/** Divide a lista em blocos de produto, guardando a seção (condição e região) em que cada um está. */
export function dividirBlocos(texto: string): Bloco[] {
  const blocos: string[] = []
  let atual: string[] = []
  for (const l of texto.split(/\r?\n/)) {
    const t = l.trim()
    if (!t) {
      if (atual.length) blocos.push(atual.join('\n'))
      atual = []
      continue
    }
    const novo = atual.length > 0 && (EMOJI_SEMPRE.test(t) || (EMOJI_CONDICIONAL.test(t) && NOME_PRODUTO.test(t)))
    if (novo) {
      blocos.push(atual.join('\n'))
      atual = [t]
    } else atual.push(t)
  }
  if (atual.length) blocos.push(atual.join('\n'))

  let secao: Condicao = 'Lacrado'
  let regiaoSecao = ''
  const saida: Bloco[] = []
  for (const b of blocos) {
    const t = b.trim()
    if (!t) continue
    const up = t.toUpperCase()
    if (/SEMINOVO|GRADE|USADO|SEMI.NOVO|SEMI_NOVO/i.test(up)) secao = 'Seminovo'
    else if (/LACRADO|SELADO|NOVO|FECHADO|CAIXA FECHADA/i.test(up)) secao = 'Lacrado'

    if (!TEM_PRECO_BLOCO.test(t)) {
      // Bloco sem preço é cabeçalho de seção: a região dele vale para os blocos seguintes.
      const r = regiaoDe(t)
      if (r) regiaoSecao = r
      continue
    }

    const cab: string[] = []
    for (const l of t.split('\n')) {
      const s = l.trim()
      if (PRECO.test(s) || MARCADOR_COR.test(s)) break
      cab.push(s)
    }
    const modelo = limparModelo(cab.join(' ')) || limparModelo(t.split('\n')[0])
    saida.push({ bloco: t, secao, regiaoSecao, modelo })
  }
  return saida
}

/** Cor + preço de cada linha do bloco. Preço sozinho vale para as cores pendentes e as seguintes. */
export function lerBloco(bloco: string, modelo: string): { cor: string; preco: number }[] {
  const linhas = bloco
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  let i = 0
  while (i < linhas.length && !PRECO.test(linhas[i]) && !MARCADOR_COR.test(linhas[i])) i++

  const itens: { cor: string; preco: number }[] = []
  let ultimoPreco = 0
  const pendentes: string[] = []
  const resolverPendentes = () => {
    if (ultimoPreco && pendentes.length) {
      for (const c of pendentes) itens.push({ cor: c, preco: ultimoPreco })
      pendentes.length = 0
    }
  }

  for (; i < linhas.length; i++) {
    const l = linhas[i]
    const pm = l.match(PRECO)
    const preco = pm ? lerPreco(pm[1]) : 0
    const cor = limparCor(l.replace(PRECO_GLOBAL, '').replace(/\*+/g, ''), modelo)
    if (preco && cor) {
      resolverPendentes()
      itens.push({ cor, preco })
      ultimoPreco = preco
    } else if (preco) {
      resolverPendentes()
      ultimoPreco = preco
    } else if (cor) {
      if (ultimoPreco) itens.push({ cor, preco: ultimoPreco })
      else pendentes.push(cor)
    }
  }
  resolverPendentes()
  if (!itens.length && ultimoPreco) itens.push({ cor: '', preco: ultimoPreco })
  return itens
}

/** Lê a lista inteira: itens (uma linha por cor + preço) e erros com o texto original. */
export function lerLista(texto: string): ResultadoLista {
  const itens: ItemLista[] = []
  const erros: ErroLista[] = []

  for (const { bloco, secao, regiaoSecao, modelo } of dividirBlocos(texto)) {
    let lista = lerBloco(bloco, modelo)
    // Com cor e sem cor no mesmo bloco, valem as linhas com cor.
    if (lista.some((p) => p.cor)) lista = lista.filter((p) => p.cor)
    const vistos = new Set<string>()
    lista = lista.filter((p) => {
      const k = `${p.cor}|${p.preco}`
      if (vistos.has(k)) return false
      vistos.add(k)
      return true
    })
    if (!lista.length) {
      erros.push({ texto: bloco.slice(0, 1000), motivo: 'Nenhum preço extraído do bloco' })
      continue
    }
    if (!modelo) {
      erros.push({ texto: bloco.slice(0, 1000), motivo: 'Modelo não identificado' })
      continue
    }

    const condicao: Condicao = /\bCPO\b/i.test(bloco) ? 'CPO' : secao
    const bat = bloco.match(/🔋\s*\**\s*(\d{2,3})\s*%/u)
    const bateria = (condicao === 'Seminovo' || condicao === 'CPO') && bat ? Number(bat[1]) : null
    const regiao = regiaoDe(bloco) || regiaoSecao
    const categoria = /IPHONE/i.test(modelo) ? 'iphone' : 'outro'

    for (const p of lista) {
      itens.push({ modeloTexto: modelo, cor: p.cor, preco: p.preco, regiao, condicao, bateria, categoria, textoOriginal: bloco })
    }
  }

  if (!itens.length && !erros.length && texto.trim()) {
    erros.push({ texto: texto.trim().slice(0, 1000), motivo: 'Nenhum produto extraído' })
  }
  return { itens, erros }
}
