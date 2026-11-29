import { Suspense, type ReactNode } from 'react'
import Link from 'next/link'
import { AreaProtegida } from '@/components/AreaProtegida'
import { Roda } from '@/components/ui/Botao'

const PARTES = [
  { href: '/financeiro', rotulo: 'Resumo' },
  { href: '/financeiro/despesas', rotulo: 'Despesas' },
  { href: '/financeiro/comissoes', rotulo: 'Comissões' },
] as const

export function CascaFinanceiro({ atual, titulo, sobre, children }: { atual: (typeof PARTES)[number]['href']; titulo: string; sobre: string; children: ReactNode }) {
  return (
    <AreaProtegida area="financeiro">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="font-titulo text-3xl font-bold tracking-tight">{titulo}</h1>
          <p className="max-w-prose text-tinta-suave">{sobre}</p>
        </div>
        <nav aria-label="Partes do Financeiro" className="flex flex-wrap gap-2 border-b border-linha">
          {PARTES.map((p) => (
            <Link
              key={p.href}
              href={p.href}
              aria-current={p.href === atual ? 'page' : undefined}
              className={`-mb-px inline-flex min-h-11 items-center border-b-2 px-3 font-semibold ${
                p.href === atual ? 'border-marca text-tinta' : 'border-transparent text-tinta-suave hover:text-tinta'
              }`}
            >
              {p.rotulo}
            </Link>
          ))}
        </nav>
        <Suspense
          fallback={
            <p role="status" className="flex items-center gap-2 text-tinta-suave">
              <Roda /> Carregando…
            </p>
          }
        >
          {children}
        </Suspense>
      </div>
    </AreaProtegida>
  )
}

/** Navegação entre meses: ← anterior · mês · próximo →. */
export function NavegarMes({ base, rotulo, anterior, proximo }: { base: string; rotulo: string; anterior: string; proximo: string }) {
  return (
    <nav aria-label="Escolher o mês" className="flex flex-wrap items-center gap-3">
      <Link href={`${base}?mes=${anterior}`} className="inline-flex min-h-11 items-center rounded-lg px-3 text-tinta-suave hover:bg-superficie-2 hover:text-tinta">
        <span aria-hidden>←</span>&nbsp;Mês anterior
      </Link>
      <p className="font-titulo text-lg font-semibold text-tinta" aria-live="polite">
        {rotulo}
      </p>
      <Link href={`${base}?mes=${proximo}`} className="inline-flex min-h-11 items-center rounded-lg px-3 text-tinta-suave hover:bg-superficie-2 hover:text-tinta">
        Próximo mês&nbsp;<span aria-hidden>→</span>
      </Link>
    </nav>
  )
}
