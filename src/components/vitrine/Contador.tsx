import type { CSSProperties } from 'react'

const DIGITOS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]

/**
 * Número que "rola" até o lugar uma vez, como contador mecânico (só CSS, ver `.rolo`).
 * Leitor de tela ouve o texto inteiro; os dígitos animados são decorativos.
 */
export function Contador({ texto }: { texto: string }) {
  let digito = 0
  return (
    <span className="contador">
      <span className="sr-only">{texto}</span>
      <span aria-hidden className="contador-visual">
        {[...texto].map((ch, i) =>
          /\d/.test(ch) ? (
            <span key={i} className="rolo">
              <span className="rolo-medida">{ch}</span>
              <i style={{ '--n': Number(ch), '--d': `${digito++ * 70}ms` } as CSSProperties}>
                {DIGITOS.map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </i>
            </span>
          ) : (
            <span key={i}>{ch}</span>
          ),
        )}
      </span>
    </span>
  )
}
