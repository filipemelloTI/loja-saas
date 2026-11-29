import Link from 'next/link'
import { Aparelho } from '@/components/vitrine/Aparelho'
import type { ColunaBancada } from '@/lib/bancada'
import { formaCamera } from '@/lib/vitrine'

/**
 * A bancada: cada OS em aberto é um aparelho sobre a manta, na coluna do que está esperando.
 * A etiqueta amarela diz há quantos dias ele está na loja; fica vermelha quando passou da
 * previsão e verde quando está pronto. Tocar abre a OS.
 */
export function Bancada({ colunas }: { colunas: ColunaBancada[] }) {
  return (
    <section aria-label="Bancada" className="bancada">
      {colunas.map((c) => (
        <div key={c.chave} className={`bancada-coluna${c.chave === 'pronto' ? ' bancada-pronto' : ''}`}>
          <h2 className="flex items-baseline justify-between gap-2 px-1 font-bold">
            {c.titulo}
            <span className="numeros text-sm font-semibold text-tinta-suave">{c.ordens.length}</span>
          </h2>
          {c.ordens.length ? (
            <ul className="flex flex-col gap-2">
              {c.ordens.map((o) => {
                const nome = o.modelo ?? o.marca ?? 'Aparelho'
                const tom = c.chave === 'pronto' ? 'verde' : o.atrasada ? 'vermelha' : 'amarela'
                return (
                  <li key={o.id}>
                    <Link href={`/servico/${o.id}`} className="bancada-os">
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
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="px-1 text-sm text-tinta-suave">Nenhuma.</p>
          )}
        </div>
      ))}
    </section>
  )
}
