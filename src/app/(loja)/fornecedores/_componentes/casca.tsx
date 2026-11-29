import { Suspense, type ReactNode } from 'react'
import Link from 'next/link'
import { AreaProtegida } from '@/components/AreaProtegida'
import { Roda } from '@/components/ui/Botao'

const PARTES = [
  { href: '/fornecedores', rotulo: 'Matriz' },
  { href: '/fornecedores/nova-lista', rotulo: 'Colar lista' },
  { href: '/fornecedores/listas', rotulo: 'Listas e erros' },
  { href: '/fornecedores/depara', rotulo: 'DePara' },
  { href: '/fornecedores/cadastro', rotulo: 'Fornecedores' },
  { href: '/fornecedores/importar', rotulo: 'Importar planilha' },
] as const

/** Casca das telas de Fornecedores: título, navegação entre as partes e carregamento. */
export function CascaFornecedores({
  atual,
  titulo,
  sobre,
  children,
}: {
  atual: (typeof PARTES)[number]['href']
  titulo: string
  sobre: string
  children: ReactNode
}) {
  return (
    <AreaProtegida area="fornecedores">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="font-titulo text-3xl font-bold tracking-tight">{titulo}</h1>
          <p className="max-w-prose text-tinta-suave">{sobre}</p>
        </div>
        <nav aria-label="Partes de Fornecedores" className="flex flex-wrap gap-2 border-b border-linha">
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
