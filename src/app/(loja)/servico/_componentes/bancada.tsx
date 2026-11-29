'use client'

import Link from 'next/link'
import { useOptimistic, useState, useTransition, type DragEvent } from 'react'
import { Aparelho } from '@/components/vitrine/Aparelho'
import { destinoNaColuna, motivoBloqueio, type CartaoBancada, type ChaveColuna, type ColunaBancada } from '@/lib/bancada'
import type { Perfil } from '@/lib/tipos'
import { formaCamera } from '@/lib/vitrine'
import { moverNaBancada } from '../acoes'

type Aviso = { tipo: 'erro' | 'ok'; texto: string; osId?: string }

/**
 * A bancada: cada OS em aberto é um aparelho sobre a manta, na coluna do que está esperando.
 * Arrastar para outra coluna muda a etapa de verdade, pelas mesmas regras dos botões da OS
 * (o servidor confere de novo). No celular e no teclado, "Mover para…" faz o mesmo.
 */
export function Bancada({ colunas, perfil, somenteLeitura }: { colunas: ColunaBancada[]; perfil: Perfil | null; somenteLeitura: boolean }) {
  const [vista, moverLocal] = useOptimistic(colunas, (atual, m: { id: string; para: ChaveColuna }) => {
    const cartao = atual.flatMap((c) => c.ordens).find((o) => o.id === m.id)
    if (!cartao) return atual
    return atual.map((c) => ({
      ...c,
      ordens: c.chave === m.para ? [...c.ordens.filter((o) => o.id !== m.id), cartao] : c.ordens.filter((o) => o.id !== m.id),
    }))
  })
  const [arrastando, setArrastando] = useState<CartaoBancada | null>(null)
  const [sobre, setSobre] = useState<ChaveColuna | null>(null)
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const [, iniciar] = useTransition()
  const podeMover = !somenteLeitura && perfil !== null

  const colunaDe = (o: CartaoBancada) => vista.find((c) => c.ordens.some((x) => x.id === o.id))?.chave
  const pode = (o: CartaoBancada, para: ChaveColuna) => podeMover && colunaDe(o) !== para && destinoNaColuna(o, para, perfil!) !== null

  function mover(o: CartaoBancada, para: ChaveColuna) {
    if (colunaDe(o) === para) return
    if (!pode(o, para)) {
      setAviso({ tipo: 'erro', texto: `OS nº ${o.numero}: ${motivoBloqueio(o, para)}`, osId: o.id })
      return
    }
    const titulo = vista.find((c) => c.chave === para)?.titulo
    iniciar(async () => {
      moverLocal({ id: o.id, para })
      const r = await moverNaBancada(o.id, para)
      setAviso(r.ok ? { tipo: 'ok', texto: `OS nº ${o.numero} foi para “${titulo}”.` } : { tipo: 'erro', texto: `OS nº ${o.numero}: ${r.erro}`, osId: o.id })
    })
  }

  function soltar(e: DragEvent, para: ChaveColuna) {
    e.preventDefault()
    setSobre(null)
    if (arrastando) mover(arrastando, para)
    setArrastando(null)
  }

  return (
    <div className="flex flex-col gap-2">
      <section aria-label="Bancada" className="bancada" data-arrastando={arrastando ? '' : undefined}>
        {vista.map((c) => {
          const alvo = arrastando ? pode(arrastando, c.chave) : false
          return (
            <div
              key={c.chave}
              className={`bancada-coluna${c.chave === 'pronto' ? ' bancada-pronto' : ''}`}
              data-alvo={arrastando ? (alvo ? 'sim' : 'nao') : undefined}
              data-sobre={sobre === c.chave ? '' : undefined}
              onDragOver={(e) => {
                if (!arrastando) return
                e.preventDefault()
                // Aceita o soltar mesmo onde não pode: aí a bancada explica o porquê em vez de ignorar.
                e.dataTransfer.dropEffect = 'move'
                if (sobre !== c.chave) setSobre(c.chave)
              }}
              onDragLeave={() => sobre === c.chave && setSobre(null)}
              onDrop={(e) => soltar(e, c.chave)}
            >
              <h2 className="flex items-baseline justify-between gap-2 px-1 font-bold">
                {c.titulo}
                <span className="numeros text-sm font-semibold text-tinta-suave">{c.ordens.length}</span>
              </h2>
              {c.ordens.length ? (
                <ul className="flex flex-col gap-2">
                  {c.ordens.map((o) => (
                    <Cartao
                      key={o.id}
                      o={o}
                      pronto={c.chave === 'pronto'}
                      colunas={podeMover ? vista.filter((x) => x.chave !== c.chave && pode(o, x.chave)) : []}
                      aoArrastar={podeMover ? setArrastando : undefined}
                      aoMover={(para) => mover(o, para)}
                    />
                  ))}
                </ul>
              ) : (
                <p className="px-1 text-sm text-tinta-suave">{arrastando && alvo ? 'Solte aqui.' : 'Nenhuma.'}</p>
              )}
            </div>
          )
        })}
      </section>
      <div aria-live="polite">
        {aviso && (
          <p className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-3 py-2 text-sm ${aviso.tipo === 'ok' ? 'bg-marca-suave text-marca-forte' : 'bg-sinal-suave text-sobre-sinal-suave'}`}>
            {aviso.texto}
            {aviso.osId && (
              <Link href={`/servico/${aviso.osId}`} className="font-semibold underline">
                Abrir a OS
              </Link>
            )}
          </p>
        )}
      </div>
    </div>
  )
}

function Cartao({
  o,
  pronto,
  colunas,
  aoArrastar,
  aoMover,
}: {
  o: CartaoBancada
  pronto: boolean
  colunas: ColunaBancada[]
  aoArrastar?: (o: CartaoBancada | null) => void
  aoMover: (para: ChaveColuna) => void
}) {
  const nome = o.modelo ?? o.marca ?? 'Aparelho'
  const tom = pronto ? 'verde' : o.atrasada ? 'vermelha' : 'amarela'
  return (
    <li
      className="bancada-cartao"
      draggable={!!aoArrastar}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', o.id)
        aoArrastar?.(o)
      }}
      onDragEnd={() => aoArrastar?.(null)}
    >
      <Link href={`/servico/${o.id}`} className="bancada-os" draggable={false}>
        <Aparelho hex={null} camera={formaCamera(o.marca ?? '')} tamanho="mini" />
        <span className="flex min-w-0 flex-col gap-0.5">
          <b className="truncate">{nome}</b>
          <span className="truncate text-sm text-tinta-suave">{o.interna ? 'OS interna' : (o.clienteNome ?? 'Sem cliente')}</span>
          <span className={`bancada-etq bancada-etq-${tom} numeros`}>
            nº {o.numero} · {o.dias === 0 ? 'hoje' : `${o.dias} ${o.dias === 1 ? 'dia' : 'dias'}`}
            {o.atrasada && ' · atrasada'}
          </span>
        </span>
      </Link>
      {colunas.length > 0 && (
        <label className="bancada-mover">
          <span className="sr-only">Mover a OS nº {o.numero} para</span>
          <select
            value=""
            onChange={(e) => e.target.value && aoMover(e.target.value as ChaveColuna)}
            className="bancada-mover-select"
          >
            <option value="">Mover para…</option>
            {colunas.map((c) => (
              <option key={c.chave} value={c.chave}>
                {c.titulo}
              </option>
            ))}
          </select>
        </label>
      )}
    </li>
  )
}
