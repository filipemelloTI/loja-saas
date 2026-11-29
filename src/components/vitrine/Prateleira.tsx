import Link from 'next/link'
import { formatarReais } from '@/lib/dinheiro'
import type { NichoVitrine } from '@/lib/vitrine'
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

/** Uma fileira de nichos, um por modelo. No celular rola de lado; nunca estoura a largura. */
export function Prateleira({ nichos }: { nichos: NichoVitrine[] }) {
  return (
    <ul aria-label="Aparelhos à venda por modelo" className="prateleira">
      {nichos.map((n, i) => {
        const e = etiqueta(n)
        const visiveis = n.unidades.slice(0, MAX_NA_PRATELEIRA)
        const sobra = n.unidades.length - visiveis.length
        return (
          <li key={n.chave} className="nicho" style={{ animationDelay: `${Math.min(i, 8) * 90}ms` }}>
            <Link href={`/estoque?aba=aparelhos&q=${encodeURIComponent(n.modelo)}`} className="nicho-link">
              <span className="nicho-aparelhos">
                {visiveis.map((u) => (
                  <Aparelho key={u.id} hex={u.hex} camera={n.camera} parado={u.parado} />
                ))}
                {sobra > 0 && <span className="nicho-sobra numeros">+{sobra}</span>}
              </span>
              <span className="nicho-vidro" aria-hidden />
              <span className="nicho-etq">
                <b>{n.modelo}</b>
                <span>
                  {n.unidades.length} {n.unidades.length === 1 ? 'unidade' : 'unidades'}
                  {n.armazenamentos.length > 0 && ` · ${n.armazenamentos.join(', ')}`}
                </span>
                {n.precoMin !== null && <span className="nicho-preco numeros">{formatarReais(n.precoMin)}</span>}
                {e && <span className={`selo-${e.tom}`}>{e.texto}</span>}
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
