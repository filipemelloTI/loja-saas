import type { Aparelho } from '@/lib/estoque'
import type { LucroModelo } from '@/lib/financeiro'
import { corDoAparelho, escolherDestaque, formaCamera, luzDaHora, montarVitrine } from '@/lib/vitrine'

const HOJE = new Date('2026-11-27T15:00:00-03:00')
const diasAtras = (d: number) => new Date(HOJE.getTime() - d * 86_400_000).toISOString()

function ap(p: Partial<Aparelho>): Aparelho {
  return {
    id: Math.random().toString(36).slice(2),
    marca: 'Apple',
    modelo: 'iPhone 13',
    cor: null,
    armazenamento: '128 GB',
    condicao: 'seminovo',
    bateria: null,
    imei: null,
    precoVenda: 2900,
    situacao: 'disponivel',
    observacao: null,
    entradaEm: diasAtras(2),
    custo: null,
    ...p,
  }
}

const modelo = (m: string, quantidade: number, lucro = 100): LucroModelo => ({ modelo: m, quantidade, receita: 0, custo: 0, lucro })

describe('corDoAparelho', () => {
  it('reconhece o nome sem ligar para acento, hífen ou caixa', () => {
    expect(corDoAparelho('Meia-noite')).not.toBeNull()
    expect(corDoAparelho('meia noite')).toBe(corDoAparelho('Meia-noite'))
    expect(corDoAparelho('LILÁS')).toBe(corDoAparelho('lilas'))
  })
  it('devolve null para cor desconhecida, vazia ou ausente', () => {
    expect(corDoAparelho('Grafite fosco')).toBeNull()
    expect(corDoAparelho('  ')).toBeNull()
    expect(corDoAparelho(null)).toBeNull()
  })
})

describe('formaCamera', () => {
  it('escolhe pela marca', () => {
    expect(formaCamera('Apple')).toBe('apple')
    expect(formaCamera('iPhone')).toBe('apple')
    expect(formaCamera('SAMSUNG')).toBe('samsung')
    expect(formaCamera('Motorola')).toBe('motorola')
    expect(formaCamera('Xiaomi')).toBe('generica')
  })
})

describe('montarVitrine', () => {
  it('agrupa só os disponíveis por marca e modelo e conta os parados', () => {
    const nichos = montarVitrine(
      [
        ap({ cor: 'Azul', entradaEm: diasAtras(41) }),
        ap({ cor: 'Estelar' }),
        ap({ cor: 'Meia-noite', entradaEm: diasAtras(30) }),
        ap({ marca: 'Motorola', modelo: 'Moto G84', situacao: 'vendido' }),
        ap({ marca: 'Motorola', modelo: 'Moto G84', situacao: 'reservado' }),
      ],
      HOJE,
    )
    expect(nichos).toHaveLength(1)
    const [n] = nichos
    expect(n.modelo).toBe('iPhone 13')
    expect(n.unidades).toHaveLength(3)
    expect(n.parados).toBe(1)
    expect(n.diasMaisParado).toBe(41)
    expect(n.camera).toBe('apple')
    expect(n.precoMin).toBe(2900)
  })
  it('cada unidade leva os dados da ficha, com só o final do IMEI', () => {
    const [n] = montarVitrine([ap({ cor: 'Azul', imei: '350000000000003', bateria: 86, custo: 2050 })], HOJE)
    expect(n.unidades[0]).toMatchObject({ cor: 'Azul', imeiFinal: '0003', bateria: 86, preco: 2900, custo: 2050, armazenamento: '128 GB', condicao: 'seminovo' })
  })
  it('ordena pelo modelo com mais unidades', () => {
    const nichos = montarVitrine([ap({ modelo: 'iPhone 11' }), ap({ modelo: 'iPhone 12' }), ap({ modelo: 'iPhone 12' })], HOJE)
    expect(nichos.map((n) => n.modelo)).toEqual(['iPhone 12', 'iPhone 11'])
  })
})

describe('escolherDestaque', () => {
  it('sem estoque e sem venda não há destaque', () => {
    expect(escolherDestaque([], null)).toBeNull()
    expect(escolherDestaque([], [])).toBeNull()
  })
  it('é o modelo que mais vendeu no mês, com as cores em estoque', () => {
    const nichos = montarVitrine([ap({ cor: 'Azul' }), ap({ cor: 'Rosa' }), ap({ cor: 'Azul' }), ap({ modelo: 'iPhone 12' })], HOJE)
    const d = escolherDestaque(nichos, [modelo('Apple iPhone 12', 3, 900), modelo('Apple iPhone 13', 5, 400)])
    expect(d).toMatchObject({ marca: 'Apple', modelo: 'iPhone 13', vendidos: 5, lucro: 400 })
    expect(d?.cores.map((c) => c.nome)).toEqual(['Azul', 'Rosa'])
  })
  it('vale mesmo quando o modelo vendido acabou no estoque', () => {
    const d = escolherDestaque([], [modelo('Samsung Galaxy S23', 2)])
    expect(d).toMatchObject({ marca: 'Samsung', modelo: 'Galaxy S23', vendidos: 2, cores: [] })
  })
  it('sem venda (ou sem acesso às vendas) usa o modelo com mais unidades', () => {
    const nichos = montarVitrine([ap({ modelo: 'iPhone 11' }), ap({ modelo: 'iPhone 12' }), ap({ modelo: 'iPhone 12' })], HOJE)
    expect(escolherDestaque(nichos, null)).toMatchObject({ modelo: 'iPhone 12', vendidos: null, lucro: null })
  })
})

describe('luzDaHora', () => {
  it('manhã fria, tarde neutra, fim do dia âmbar', () => {
    expect(luzDaHora(9)).toBe('manha')
    expect(luzDaHora(11)).toBe('tarde')
    expect(luzDaHora(16)).toBe('tarde')
    expect(luzDaHora(17)).toBe('fim')
  })
})
