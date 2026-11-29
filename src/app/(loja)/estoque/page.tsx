import { Suspense } from 'react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { Prateleira } from '@/components/vitrine/Prateleira'
import { montarVitrine } from '@/lib/vitrine'
import { AreaProtegida } from '@/components/AreaProtegida'
import { classesBotao, Roda } from '@/components/ui/Botao'
import { parado, repor } from '@/lib/estoque'
import { ListaAparelhos, ListaItens, Abas, Busca, type Aba } from './_componentes/lista'
import { Historico } from './_componentes/historico'
import { carregarEstoque, carregarMovimentos } from './dados'

export const metadata: Metadata = { title: 'Estoque' }

type Props = { searchParams: Promise<{ aba?: string | string[]; q?: string | string[] }> }

const primeiro = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v) ?? ''

export default function PaginaEstoque({ searchParams }: Props) {
  return (
    <AreaProtegida area="estoque">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="font-titulo text-3xl font-bold tracking-tight">Estoque</h1>
          <p className="max-w-prose text-tinta-suave">
            Peças, acessórios e aparelhos da loja. Toque num item para ver o histórico de entradas e saídas.
          </p>
        </div>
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
  const busca = await searchParams
  const bruta = primeiro(busca.aba)
  const aba: Aba = bruta === 'aparelhos' || bruta === 'movimentos' ? bruta : 'itens'
  const q = primeiro(busca.q).trim().slice(0, 80)
  const { itens, aparelhos, perfil, podeGravar } = await carregarEstoque()
  const dono = perfil === 'dono'

  const aRepor = itens.filter((i) => repor(i)).length
  const parados = aparelhos.filter((a) => parado(a)).length
  const termo = q.toLowerCase()
  const itensFiltrados = termo ? itens.filter((i) => i.nome.toLowerCase().includes(termo)) : itens
  const aparelhosFiltrados = termo
    ? aparelhos.filter((a) => [a.marca, a.modelo, a.cor, a.armazenamento, a.imei].some((c) => c?.toLowerCase().includes(termo)))
    : aparelhos

  return (
    <>
      {podeGravar && (
        <div className="flex flex-wrap gap-2">
          <Link href="/estoque/entrada" className={classesBotao('primario')}>
            Registrar entrada
          </Link>
          <Link href="/estoque/itens/novo" className={classesBotao('secundario')}>
            Novo item
          </Link>
        </div>
      )}

      {(aRepor > 0 || parados > 0) && (
        <ul aria-label="Alertas do estoque" className="flex flex-col gap-1 rounded-lg border border-sinal bg-sinal-suave px-4 py-3 text-sm text-sobre-sinal-suave">
          {aRepor > 0 && (
            <li>
              <strong className="numeros">{aRepor}</strong> {aRepor === 1 ? 'item chegou' : 'itens chegaram'} ao estoque mínimo.
            </li>
          )}
          {parados > 0 && (
            <li>
              <strong className="numeros">{parados}</strong> {parados === 1 ? 'aparelho está' : 'aparelhos estão'} à venda há mais de 30 dias.
            </li>
          )}
        </ul>
      )}

      <Abas atual={aba} q={q} />
      {aba !== 'movimentos' && <Busca aba={aba} q={q} />}

      {aba === 'itens' && <ListaItens itens={itensFiltrados} dono={dono} podeGravar={podeGravar} filtrado={!!q} />}
      {aba === 'aparelhos' && aparelhosFiltrados.some((x) => x.situacao === 'disponivel') && (
        <section aria-label="Vitrine dos aparelhos à venda" className="vitrine px-3 pt-4 sm:px-4">
          <Prateleira nichos={montarVitrine(aparelhosFiltrados)} />
        </section>
      )}
      {aba === 'aparelhos' && <ListaAparelhos aparelhos={aparelhosFiltrados} dono={dono} podeGravar={podeGravar} filtrado={!!q} />}
      {aba === 'movimentos' && <Movimentos dono={dono} />}
    </>
  )
}

async function Movimentos({ dono }: { dono: boolean }) {
  return <Historico movimentos={await carregarMovimentos()} dono={dono} comItem />
}
