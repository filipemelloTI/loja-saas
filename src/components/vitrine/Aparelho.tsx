import type { CSSProperties } from 'react'
import type { FormaCamera } from '@/lib/vitrine'

/**
 * Aparelho desenhado de costas, só com CSS (classes `.cel*` em globals.css). Cor real quando o
 * nome é conhecido; senão um cinza neutro. "Parado" perde a cor e junta poeira.
 */
export function Aparelho({
  hex,
  camera,
  parado = false,
  tamanho = 'normal',
  rotulo,
}: {
  hex: string | null
  camera: FormaCamera
  parado?: boolean
  tamanho?: 'normal' | 'alto' | 'mini'
  /** Texto para leitor de tela; sem ele o desenho é decorativo. */
  rotulo?: string
}) {
  const estilo = { '--c': hex ?? 'var(--cel-sem-cor)' } as CSSProperties
  return (
    <span
      role={rotulo ? 'img' : undefined}
      aria-label={rotulo}
      aria-hidden={rotulo ? undefined : true}
      className={`cel cel-${tamanho} cel-${camera}${parado ? ' cel-parado' : ''}`}
      style={estilo}
    >
      <i className="cel-cam" />
    </span>
  )
}
