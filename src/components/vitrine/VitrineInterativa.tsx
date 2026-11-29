'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { classesBotao } from '@/components/ui/Botao'
import { formatarReais } from '@/lib/dinheiro'
import type { Destaque, FormaCamera, NichoVitrine, UnidadeVitrine } from '@/lib/vitrine'
import { Palco3D } from './Palco3D'
import { Prateleira } from './Prateleira'

type Escolha = { nicho: NichoVitrine; unidade: UnidadeVitrine }

/** Nome do "voo" na View Transition: o aparelho da prateleira vira o do pedestal. */
const VOO = 'aparelho-voando'

const semMovimento = () => typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * A vitrine do Início. Clicar num aparelho da prateleira o leva ao pedestal (voando, onde o
 * navegador sabe animar) e abre a ficha dele; "Voltar ao destaque" ou Esc devolvem o destaque do mês.
 */
export function VitrineInterativa({
  destaque,
  tituloDestaque,
  nichos,
  nomeLoja,
  luz,
  podeVender,
}: {
  destaque: (Destaque & { camera: FormaCamera }) | null
  tituloDestaque: string
  nichos: NichoVitrine[]
  nomeLoja: string
  luz: string
  podeVender: boolean
}) {
  const [escolha, setEscolha] = useState<Escolha | null>(null)
  const ficha = useRef<HTMLDivElement>(null)
  const total = nichos.reduce((s, n) => s + n.unidades.length, 0)

  function trocar(nova: Escolha | null, origem?: HTMLElement) {
    const aplicar = () => flushSync(() => setEscolha(nova))
    if (semMovimento() || !document.startViewTransition) {
      aplicar()
      return
    }
    if (origem) origem.style.viewTransitionName = VOO
    const t = document.startViewTransition(() => {
      if (origem) origem.style.viewTransitionName = ''
      aplicar()
    })
    t.finished.finally(() => {
      if (origem) origem.style.viewTransitionName = ''
    })
  }

  useEffect(() => {
    if (!escolha) return
    ficha.current?.focus({ preventScroll: true })
    const sair = (e: KeyboardEvent) => e.key === 'Escape' && trocar(null)
    window.addEventListener('keydown', sair)
    return () => window.removeEventListener('keydown', sair)
  }, [escolha])

  return (
    <section aria-label="Vitrine" className="vitrine grid lg:grid-cols-[320px_1fr]" data-luz={luz}>
      <div className="vitrine-divisa flex flex-col items-center gap-1 border-b px-5 pt-5 pb-5 lg:border-r lg:border-b-0">
        <h2 className="self-stretch text-sm font-semibold text-sobre-vitrine-suave">{escolha ? 'Na vitrine' : tituloDestaque}</h2>
        {escolha ? (
          <>
            <div style={{ viewTransitionName: VOO }}>
              <Palco3D
                key={escolha.unidade.id}
                modelo={`${escolha.nicho.marca} ${escolha.nicho.modelo}`}
                camera={escolha.nicho.camera}
                cores={escolha.unidade.cor ? [{ nome: escolha.unidade.cor, hex: escolha.unidade.hex }] : []}
                nomeLoja={nomeLoja}
              />
            </div>
            <Ficha ref={ficha} escolha={escolha} podeVender={podeVender} voltar={() => trocar(null)} temDestaque={!!destaque} />
          </>
        ) : destaque ? (
          <>
            <Palco3D modelo={`${destaque.marca} ${destaque.modelo}`} camera={destaque.camera} cores={destaque.cores} nomeLoja={nomeLoja} />
            <p className="text-xl font-extrabold tracking-tight">{destaque.modelo}</p>
            <p className="text-center text-sm text-balance text-sobre-vitrine-suave">
              {destaque.vendidos ? (
                <>
                  <strong className="text-sobre-vitrine">
                    {destaque.vendidos} {destaque.vendidos === 1 ? 'vendido' : 'vendidos'}
                  </strong>{' '}
                  no mês
                  {destaque.lucro !== null && <> · {formatarReais(destaque.lucro)} de lucro</>}
                </>
              ) : (
                'O modelo com mais unidades à venda'
              )}
            </p>
            {total > 0 && <p className="mt-1 text-center text-xs text-sobre-vitrine-suave">Toque num aparelho da vitrine para ver a ficha dele aqui.</p>}
          </>
        ) : (
          <div className="palco">
            <div className="palco-cena grid place-items-center" aria-hidden>
              <span className="palco-pedestal" />
            </div>
            <p className="max-w-56 text-center text-sm text-sobre-vitrine-suave">Seu destaque aparece aqui quando o primeiro aparelho entrar no estoque.</p>
          </div>
        )}
      </div>

      <div className="min-w-0 px-4 pt-5 lg:px-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
          <h2 className="text-lg font-bold">Sua vitrine</h2>
          <p className="text-sm text-sobre-vitrine-suave">
            {total} {total === 1 ? 'aparelho à venda' : 'aparelhos à venda'}
          </p>
        </div>
        {nichos.length ? (
          <Prateleira nichos={nichos} selecionado={escolha?.unidade.id ?? null} aoEscolher={(nicho, unidade, origem) => trocar({ nicho, unidade }, origem)} />
        ) : (
          <p className="px-1 py-10 text-sobre-vitrine-suave">
            Nenhum aparelho à venda.{' '}
            <Link href="/estoque/entrada" className="font-semibold text-sobre-vitrine underline">
              Dar entrada no estoque
            </Link>
          </p>
        )}
      </div>
    </section>
  )
}

function Ficha({
  ref,
  escolha,
  podeVender,
  voltar,
  temDestaque,
}: {
  ref: React.Ref<HTMLDivElement>
  escolha: Escolha
  podeVender: boolean
  voltar: () => void
  temDestaque: boolean
}) {
  const { nicho, unidade: u } = escolha
  const margem = u.custo !== null && u.preco !== null ? u.preco - u.custo : null
  const linhas: [string, string][] = [
    ['Condição', u.condicao === 'novo' ? 'Novo' : 'Seminovo'],
    ...(u.bateria !== null ? ([['Bateria', `${u.bateria}%`]] as [string, string][]) : []),
    ...(u.imeiFinal ? ([['IMEI', `final ${u.imeiFinal}`]] as [string, string][]) : []),
    ['Na loja há', `${u.dias} ${u.dias === 1 ? 'dia' : 'dias'}`],
    ...(margem !== null ? ([['Margem', formatarReais(margem)]] as [string, string][]) : []),
  ]
  return (
    <div ref={ref} tabIndex={-1} aria-live="polite" className="ficha flex w-full flex-col gap-3 outline-none">
      <div className="text-center">
        <p className="text-xl font-extrabold tracking-tight">{nicho.modelo}</p>
        <p className="text-sm text-sobre-vitrine-suave">{[u.cor ?? 'Cor não informada', u.armazenamento].filter(Boolean).join(' · ')}</p>
        {u.preco !== null && <p className="numeros mt-1 text-3xl font-extrabold tracking-tight">{formatarReais(u.preco)}</p>}
        {u.parado && <span className="selo-poeira inline-block">Parado há {u.dias} dias</span>}
      </div>
      <dl className="ficha-dados grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        {linhas.map(([r, v]) => (
          <div key={r} className="contents">
            <dt className="text-sobre-vitrine-suave">{r}</dt>
            <dd className="numeros text-right font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-col gap-2">
        {podeVender && (
          <Link href={`/vendas/nova?aparelho=${u.id}`} className={classesBotao('primario', 'w-full')}>
            Vender este
          </Link>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Link href={`/estoque/aparelhos/${u.id}`} className="ficha-secundario">
            Ver ficha
          </Link>
          <button type="button" onClick={voltar} className="ficha-secundario">
            {temDestaque ? 'Voltar ao destaque' : 'Fechar'}
          </button>
        </div>
      </div>
    </div>
  )
}
