import { describe, expect, it } from 'vitest'
import { lerLista, lerPreco, limparCor, regiaoDe } from '@/lib/listas/parser'

// Os três formatos descritos na spec da POC (master-iphone/docs/spec-master-iphone.md §8).
const LISTA_EMOJIS = `Bom dia! Segue a lista de hoje
Pagamento à vista no Pix

📱 iPhone 16 Pro Max 256GB LL/A 🇺🇸
💰7,000.00
🔵 Azul
🟠 Laranja

📱 iPhone 15 128GB J/A 🇯🇵
💰4,200.00
⚪️ Branco`

const LISTA_TM = `*ESIM AMERICANO*
♻️ IPHONE 15 PRO 128GB
◾️ PRETO R$8900
◾️ BRANCO R$8900
◾️ AZUL R$9100

*ESIM JAPONÊS*
♻️ IPHONE 14 128GB
◾️ ROXO R$ 3.950`

const LISTA_RED = `⚫️ LACRADOS

⚫️ IPHONE 16 PRO
256GB
🔺DESERTO 💰8700
🔺NATURAL 💰8650

🔴 SEMINOVOS

🔴 IPHONE 13 128GB
🔋85%
🔺MEIA NOITE 💰2300
🔺ESTELAR 💰2350

🔴 IPHONE 12 CPO
🔋90%
💰1900
🔺AZUL
🔺VERDE`

const resumo = (texto: string) =>
  lerLista(texto).itens.map((i) => [i.modeloTexto, i.cor, i.preco, i.regiao, i.condicao, i.bateria].join(' | '))

describe('lerPreco', () => {
  it('entende os formatos dos fornecedores', () => {
    expect(lerPreco('7,000.00')).toBe(7000)
    expect(lerPreco('8900')).toBe(8900)
    expect(lerPreco('8.700')).toBe(8700)
    expect(lerPreco('8.700,50')).toBe(8700)
    expect(lerPreco('12,900.00')).toBe(12900)
  })
})

describe('regiaoDe e limparCor', () => {
  it('normaliza região e nunca troca a cor pelo modelo', () => {
    expect(regiaoDe('iPhone 15 LL/A 🇺🇸')).toBe('Americano')
    expect(regiaoDe('*ESIM JAPONÊS*')).toBe('Japonês')
    expect(regiaoDe('iPhone 15')).toBe('')
    expect(limparCor('🔺MEIA NOITE ', 'IPHONE 13 128GB')).toBe('MEIA NOITE')
    expect(limparCor('◾️ IPHONE 15 PRO 128GB', 'IPHONE 15 PRO 128GB')).toBe('')
    expect(limparCor('(lacrado) AZUL', 'X')).toBe('AZUL')
  })
})

describe('lerLista', () => {
  it('lista com emojis: preço do bloco vale para as cores das linhas seguintes', () => {
    expect(resumo(LISTA_EMOJIS)).toEqual([
      'iPhone 16 Pro Max 256GB LL/A | AZUL | 7000 | Americano | Lacrado | ',
      'iPhone 16 Pro Max 256GB LL/A | LARANJA | 7000 | Americano | Lacrado | ',
      'iPhone 15 128GB J/A | BRANCO | 4200 | Japonês | Lacrado | ',
    ])
  })

  it('lista TM: cor e preço na mesma linha, região vem do cabeçalho da seção', () => {
    expect(resumo(LISTA_TM)).toEqual([
      'IPHONE 15 PRO 128GB | PRETO | 8900 | Americano | Lacrado | ',
      'IPHONE 15 PRO 128GB | BRANCO | 8900 | Americano | Lacrado | ',
      'IPHONE 15 PRO 128GB | AZUL | 9100 | Americano | Lacrado | ',
      'IPHONE 14 128GB | ROXO | 3950 | Japonês | Lacrado | ',
    ])
  })

  it('lista RED Cell: modelo em duas linhas, seções lacrado/seminovo, bateria e CPO', () => {
    expect(resumo(LISTA_RED)).toEqual([
      'IPHONE 16 PRO 256GB | DESERTO | 8700 |  | Lacrado | ',
      'IPHONE 16 PRO 256GB | NATURAL | 8650 |  | Lacrado | ',
      'IPHONE 13 128GB | MEIA NOITE | 2300 |  | Seminovo | 85',
      'IPHONE 13 128GB | ESTELAR | 2350 |  | Seminovo | 85',
      'IPHONE 12 CPO | AZUL | 1900 |  | CPO | 90',
      'IPHONE 12 CPO | VERDE | 1900 |  | CPO | 90',
    ])
  })

  it('mesmo produto em cores diferentes nunca se mistura; texto original fica guardado', () => {
    const { itens } = lerLista(LISTA_TM)
    expect(new Set(itens.filter((i) => i.modeloTexto === 'IPHONE 15 PRO 128GB').map((i) => i.cor)).size).toBe(3)
    expect(itens[0].textoOriginal).toContain('♻️ IPHONE 15 PRO 128GB')
    expect(itens.every((i) => i.categoria === 'iphone')).toBe(true)
  })

  it('não-iPhone vira "outro"; texto sem lista vira erro', () => {
    expect(lerLista('📱 AirPods Pro 2\n💰1,500.00').itens[0]).toMatchObject({ categoria: 'outro', preco: 1500 })
    expect(lerLista('Bom dia, hoje não tem lista').erros).toEqual([{ texto: 'Bom dia, hoje não tem lista', motivo: 'Nenhum produto extraído' }])
  })
})
