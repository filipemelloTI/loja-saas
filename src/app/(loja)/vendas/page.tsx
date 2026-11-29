import { Suspense } from 'react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { AreaProtegida } from '@/components/AreaProtegida'
import { classesBotao, Roda } from '@/components/ui/Botao'
import { Selo } from '@/components/ui/Selo'
import { TabelaResponsiva } from '@/components/ui/TabelaResponsiva'
import { formatarReais } from '@/lib/dinheiro'
import { formatarDataHora } from '@/lib/formatar'
import type { ResumoVenda } from '@/lib/vendas'
import { listarVendas } from './dados'

export const metadata: Metadata = { title: 'Vendas' }

export default function PaginaVendas() {
  return (
    <AreaProtegida area="vendas">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="font-titulo text-3xl font-bold tracking-tight">Vendas</h1>
          <p className="max-w-prose text-tinta-suave">
            Aparelhos, peças e acessórios vendidos no balcão. O estoque baixa na hora da venda.
          </p>
        </div>
        <Suspense
          fallback={
            <p role="status" className="flex items-center gap-2 text-tinta-suave">
              <Roda /> Carregando…
            </p>
          }
        >
          <Conteudo />
        </Suspense>
      </div>
    </AreaProtegida>
  )
}

async function Conteudo() {
  const { vendas, dono, podeVender } = await listarVendas()
  return (
    <>
      {podeVender && (
        <div>
          <Link href="/vendas/nova" className={classesBotao('primario')}>
            Nova venda
          </Link>
        </div>
      )}
      <TabelaResponsiva
        legenda="Vendas da loja"
        linhas={vendas}
        chave={(v) => v.id}
        vazio={podeVender ? 'Nenhuma venda ainda. Toque em “Nova venda” para registrar a primeira.' : 'Nenhuma venda ainda.'}
        colunas={[
          {
            titulo: 'Nº',
            valor: (v) => (
              <span className="inline-flex flex-wrap items-center gap-2">
                <Link href={`/vendas/${v.id}`} className="numeros text-marca-forte underline-offset-4 hover:underline">
                  Nº {v.numero}
                </Link>
                {v.cancelada && <Selo tom="perigo">Cancelada</Selo>}
              </span>
            ),
          },
          { titulo: 'Quando', valor: (v) => <span className="numeros">{formatarDataHora(v.criadoEm)}</span> },
          { titulo: 'Cliente', valor: (v) => v.clienteNome ?? 'Balcão' },
          { titulo: 'Total', alinhar: 'direita', valor: (v) => <span className="numeros">{formatarReais(v.total)}</span> },
          ...(dono
            ? [
                {
                  titulo: 'Lucro',
                  alinhar: 'direita' as const,
                  valor: (v: ResumoVenda) => <span className="numeros">{v.lucro === null ? '—' : formatarReais(v.lucro)}</span>,
                },
              ]
            : []),
        ]}
      />
    </>
  )
}
