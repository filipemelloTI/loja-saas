import Link from 'next/link'
import type { CSSProperties, MouseEvent } from 'react'
import { formatarReais } from '@/lib/dinheiro'
import type { NichoVitrine, UnidadeVitrine } from '@/lib/vitrine'
import { Aparelho } from './Aparelho'

const MAX_NA_PRATELEIRA = 5

function etiqueta(n: NichoVitrine) {
  if (n.parados > 0) {
    const todos = n.parados === n.unidades.length
    if (n.parados === 1 && !todos) {
      const u = n.unidades.find((x) => x.parado)
      return { tom: 'poeira', texto: `${u?.cor ?? 'Um'}: ${u?.dias} dias parado` }
    }
    return { tom: 'poeira', texto: `${todos && n.parados > 1 ? `Os ${n.parados}` : n.parados} parados há ${n.diasMaisParado} dias` }
  }
  if (n.unidades.length === 1) return { tom: 'saindo', texto: 'Último' }
  return null
}

const rotuloUnidade = (n: NichoVitrine, u: UnidadeVitrine) =>
  [n.modelo, u.cor, u.armazenamento, u.preco !== null ? formatarReais(u.preco) : null, u.parado ? `parado há ${u.dias} dias` : null]
    .filter(Boolean)
    .join(', ')

/**
 * Uma fileira de nichos, um por modelo. No celular rola de lado; nunca estoura a largura.
 * Com `aoEscolher` (Início), cada aparelho vira um botão que o leva ao pedestal; sem ele
 * (Estoque), o nicho inteiro é um link que filtra a lista pelo modelo.
 */
export function Prateleira({
  nichos,
  aoEscolher,
  selecionado,
}: {
  nichos: NichoVitrine[]
  aoEscolher?: (nicho: NichoVitrine, unidade: UnidadeVitrine, origem: HTMLElement) => void
  selecionado?: string | null
}) {
  const filtro = (n: NichoVitrine) => `/estoque?aba=aparelhos&q=${encodeURIComponent(n.modelo)}`
  return (
    <ul aria-label="Aparelhos à venda por modelo" className="prateleira">
      {nichos.map((n, i) => {
        const e = etiqueta(n)
        const visiveis = n.unidades.slice(0, MAX_NA_PRATELEIRA)
        const sobra = n.unidades.length - visiveis.length
        const aparelhos = (
          <span className="nicho-aparelhos">
            {visiveis.map((u) =>
              aoEscolher ? (
                <button
                  key={u.id}
                  type="button"
                  className="nicho-unidade"
                  aria-label={`${rotuloUnidade(n, u)}. Mostrar no pedestal`}
                  aria-pressed={selecionado === u.id}
                  onClick={(ev: MouseEvent<HTMLButtonElement>) => aoEscolher(n, u, ev.currentTarget)}
                >
                  <Aparelho hex={u.hex} camera={n.camera} parado={u.parado} />
                </button>
              ) : (
                <Aparelho key={u.id} hex={u.hex} camera={n.camera} parado={u.parado} />
              ),
            )}
            {sobra > 0 && <span className="nicho-sobra numeros">+{sobra}</span>}
          </span>
        )
        const etq = (
          <span className="nicho-etq">
            {aoEscolher ? (
              <Link href={filtro(n)} className="nicho-modelo">
                {n.modelo}
              </Link>
            ) : (
              <b>{n.modelo}</b>
            )}
            <span>
              {n.unidades.length} {n.unidades.length === 1 ? 'unidade' : 'unidades'}
              {n.armazenamentos.length > 0 && ` · ${n.armazenamentos.join(', ')}`}
            </span>
            {n.precoMin !== null && <span className="nicho-preco numeros">{formatarReais(n.precoMin)}</span>}
            {e && <span className={`selo-${e.tom}`}>{e.texto}</span>}
          </span>
        )
        return (
          <li key={n.chave} className="nicho" style={{ animationDelay: `${Math.min(i, 8) * 90}ms` } as CSSProperties}>
            {aoEscolher ? (
              <div className="nicho-link">
                {aparelhos}
                <span className="nicho-vidro" aria-hidden />
                {etq}
              </div>
            ) : (
              <Link href={filtro(n)} className="nicho-link">
                {aparelhos}
                <span className="nicho-vidro" aria-hidden />
                {etq}
              </Link>
            )}
          </li>
        )
      })}
    </ul>
  )
}
