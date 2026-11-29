'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import type { FormaCamera } from '@/lib/vitrine'

type Cor = { nome: string; hex: string | null }

const hora = () =>
  new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })
const data = () =>
  new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: 'numeric', month: 'long' })

/** Fatias empilhadas no eixo Z: dão a borda arredondada do corpo quando o aparelho gira. */
const FATIAS = [-6, -4, -2, 0, 2, 4, 6]

/**
 * O destaque do mês girando no pedestal, só com CSS 3D. A frente é uma tela de bloqueio com a hora
 * e o nome da loja; as costas, a cor e a câmera. Para no hover/foco; com "reduzir movimento",
 * fica parado num ângulo de três quartos.
 */
export function Palco3D({
  modelo,
  camera,
  cores,
  nomeLoja,
}: {
  modelo: string
  camera: FormaCamera
  cores: Cor[]
  nomeLoja: string
}) {
  const [escolhida, setEscolhida] = useState(() => cores.find((c) => c.hex) ?? cores[0] ?? null)
  const [agora, setAgora] = useState<{ hora: string; data: string } | null>(null)

  useEffect(() => {
    const tique = () => setAgora({ hora: hora(), data: data() })
    tique()
    const id = setInterval(tique, 30_000)
    return () => clearInterval(id)
  }, [])

  const estilo = { '--cor': escolhida?.hex ?? 'var(--cel-sem-cor)' } as CSSProperties

  return (
    <div className="palco">
      <div
        className="palco-cena"
        tabIndex={0}
        role="img"
        aria-label={`${modelo}${escolhida ? `, na cor ${escolhida.nome}` : ''}, girando no pedestal`}
      >
        <span className="palco-pedestal" aria-hidden />
        <span className="palco-sombra" aria-hidden />
        <div className={`palco-giro cel3d-${camera}`} style={estilo} aria-hidden>
          {FATIAS.map((z) => (
            <span key={z} className="palco-fatia" style={{ transform: `translateZ(${z}px)` }} />
          ))}
          <div className="palco-frente">
            <span className="palco-fundo" />
            <span className="palco-ilha" />
            <span className="palco-data">{agora?.data}</span>
            <span className="palco-hora">{agora?.hora}</span>
            <span className="palco-loja">{nomeLoja}</span>
            <span className="palco-brilho" />
          </div>
          <div className="palco-costas">
            <span className="palco-cam">
              <i />
              <i />
              <b />
            </span>
            <span className="palco-brilho" />
          </div>
        </div>
      </div>
      {cores.length > 1 && (
        <div role="group" aria-label="Cores em estoque" className="palco-cores">
          {cores.map((c) => (
            <button
              key={c.nome}
              type="button"
              aria-label={c.nome}
              title={c.nome}
              aria-pressed={escolhida?.nome === c.nome}
              onClick={() => setEscolhida(c)}
              style={{ '--c': c.hex ?? 'var(--cel-sem-cor)' } as CSSProperties}
            />
          ))}
        </div>
      )}
    </div>
  )
}
