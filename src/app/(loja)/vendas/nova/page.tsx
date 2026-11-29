import { Suspense } from 'react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { AreaProtegida } from '@/components/AreaProtegida'
import { Roda } from '@/components/ui/Botao'
import { Cartao } from '@/components/ui/Cartao'
import { NovaVenda } from '../_componentes/nova'
import { carregarParaVender } from '../dados'

export const metadata: Metadata = { title: 'Nova venda' }

type Props = { searchParams: Promise<{ aparelho?: string | string[] }> }

export default function PaginaNovaVenda({ searchParams }: Props) {
  return (
    <AreaProtegida area="vendas">
      <div className="flex flex-col gap-6">
        <Link href="/vendas" className="inline-flex min-h-11 items-center gap-1 self-start text-tinta-suave hover:text-tinta">
          <span aria-hidden>←</span> Vendas
        </Link>
        <h1 className="font-titulo text-3xl font-bold tracking-tight">Nova venda</h1>
        <Suspense
          fallback={
            <p role="status" className="flex items-center gap-2 text-tinta-suave">
              <Roda /> Carregando…
            </p>
          }
        >
          <Conteudo searchParams={searchParams} />
        </Suspense>
      </div>
    </AreaProtegida>
  )
}

async function Conteudo({ searchParams }: Props) {
  const { aparelho } = await searchParams
  const { vendaveis, formas, podeVender } = await carregarParaVender()
  return (
    <Cartao>
      {podeVender ? (
        <NovaVenda vendaveis={vendaveis} formas={formas} aparelhoInicial={Array.isArray(aparelho) ? aparelho[0] : aparelho} />
      ) : (
        <p className="text-tinta-suave">Só o Dono e o atendente registram vendas.</p>
      )}
    </Cartao>
  )
}
