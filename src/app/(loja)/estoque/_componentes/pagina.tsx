import { Suspense, type ReactNode } from 'react'
import Link from 'next/link'
import { AreaProtegida } from '@/components/AreaProtegida'
import { Roda } from '@/components/ui/Botao'

/** Casca das telas internas do Estoque: área protegida, voltar e carregamento. */
export function PaginaEstoque({ voltar = { href: '/estoque', rotulo: 'Estoque' }, children }: { voltar?: { href: string; rotulo: string }; children: ReactNode }) {
  return (
    <AreaProtegida area="estoque">
      <div className="flex flex-col gap-6">
        <Link href={voltar.href} className="inline-flex min-h-11 items-center gap-1 self-start text-tinta-suave hover:text-tinta">
          <span aria-hidden>←</span> {voltar.rotulo}
        </Link>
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
