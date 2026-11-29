import { Suspense } from 'react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { AreaProtegida } from '@/components/AreaProtegida'
import { classesBotao, Roda } from '@/components/ui/Botao'
import { Cartao } from '@/components/ui/Cartao'
import { formatarReais } from '@/lib/dinheiro'
import { formatarDataHora, formatarTelefone } from '@/lib/formatar'
import { rotuloPagamento, textoGarantia } from '@/lib/vendas'
import { linkWhatsApp, preencherMensagem } from '@/lib/whatsapp'
import { CancelarVenda } from '../_componentes/cancelar'
import { carregarVenda, mensagemVenda } from '../dados'

export const metadata: Metadata = { title: 'Venda' }

type Props = PageProps<'/vendas/[id]'>

export default function PaginaVenda({ params }: Props) {
  return (
    <AreaProtegida area="vendas">
      <div className="flex flex-col gap-6">
        <Link href="/vendas" className="inline-flex min-h-11 items-center gap-1 self-start text-tinta-suave hover:text-tinta">
          <span aria-hidden>←</span> Vendas
        </Link>
        <Suspense
          fallback={
            <p role="status" className="flex items-center gap-2 text-tinta-suave">
              <Roda /> Carregando…
            </p>
          }
        >
          <Conteudo params={params} />
        </Suspense>
      </div>
    </AreaProtegida>
  )
}

async function Conteudo({ params }: Pick<Props, 'params'>) {
  const { id } = await params
  const [{ venda, dono, loja }, texto] = await Promise.all([carregarVenda(id), mensagemVenda()])
  if (!venda) notFound()

  const principal = venda.itens.find((i) => i.aparelhoId) ?? venda.itens[0]
  const maiorGarantia = Math.max(0, ...venda.itens.map((i) => i.garantiaDias))
  const aviso = venda.cliente
    ? linkWhatsApp(
        venda.cliente.telefone,
        preencherMensagem(texto, {
          cliente: venda.cliente.nome.split(/\s+/)[0],
          aparelho: principal?.descricao.split(' · IMEI')[0] ?? null,
          loja,
          prazo_garantia: textoGarantia(maiorGarantia),
          link: null,
        }),
      )
    : null

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="font-titulo text-3xl font-bold tracking-tight">
          Venda <span className="numeros">Nº {venda.numero}</span>
        </h1>
        <p className="numeros text-tinta-suave">
          {formatarDataHora(venda.criadoEm)}
          {venda.vendedor && ` · ${venda.vendedor}`}
        </p>
      </div>

      <nav aria-label="Documentos da venda" className="-mt-3 flex flex-wrap gap-2">
        <Link href={`/vendas/${venda.id}/recibo`} className={classesBotao('secundario')}>
          Recibo A4
        </Link>
        <Link href={`/vendas/${venda.id}/recibo?formato=80mm`} className={classesBotao('discreto')}>
          Cupom 80 mm
        </Link>
        {venda.troca && (
          <Link href={`/vendas/${venda.id}/termo-troca`} className={classesBotao('discreto')}>
            Termo de recebimento
          </Link>
        )}
        {aviso && !venda.cancelada && (
          <a href={aviso} target="_blank" rel="noopener noreferrer" className={classesBotao('discreto')}>
            Avisar no WhatsApp
          </a>
        )}
      </nav>

      {venda.cancelada && (
        <div role="status" className="rounded-lg border border-perigo bg-perigo-suave px-4 py-3 text-sobre-perigo-suave">
          <p className="font-semibold">
            Venda cancelada em <span className="numeros">{formatarDataHora(venda.cancelada.em)}</span>.
          </p>
          {venda.cancelada.motivo && <p>Motivo: {venda.cancelada.motivo}</p>}
        </div>
      )}

      <Cartao etiqueta="Quem comprou" titulo="Cliente">
        {venda.cliente ? (
          <p className="text-tinta">
            <Link href={`/clientes/${venda.cliente.id}`} className="font-semibold text-marca hover:underline">
              {venda.cliente.nome}
            </Link>{' '}
            <span className="numeros text-tinta-suave">{formatarTelefone(venda.cliente.telefone)}</span>
          </p>
        ) : (
          <p className="text-tinta-suave">Venda no balcão, sem cliente.</p>
        )}
      </Cartao>

      <Cartao etiqueta="O que saiu" titulo="Itens">
        <ul className="flex flex-col divide-y divide-linha">
          {venda.itens.map((i) => (
            <li key={i.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
              <div className="flex min-w-0 flex-col">
                <span className="break-words text-tinta">
                  {i.aparelhoId ? (
                    <Link href={`/estoque/aparelhos/${i.aparelhoId}`} className="hover:underline">
                      {i.descricao}
                    </Link>
                  ) : (
                    i.descricao
                  )}
                </span>
                <span className="numeros text-sm text-tinta-suave">
                  {i.quantidade} × {formatarReais(i.precoUnitario)} · Garantia: {textoGarantia(i.garantiaDias)}
                  {dono && i.custoUnitario !== null && ` · Custo ${formatarReais(i.custoUnitario)}`}
                </span>
              </div>
              <span className="numeros text-tinta">{formatarReais(i.quantidade * i.precoUnitario)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 border-t border-linha pt-4 text-tinta sm:max-w-sm sm:justify-self-end">
          <dt className="text-tinta-suave">Subtotal</dt>
          <dd className="numeros text-right">{formatarReais(venda.subtotal)}</dd>
          {venda.desconto > 0 && (
            <>
              <dt className="text-tinta-suave">Desconto</dt>
              <dd className="numeros text-right">− {formatarReais(venda.desconto)}</dd>
            </>
          )}
          <dt className="font-semibold">Total</dt>
          <dd className="numeros text-right text-xl font-bold">{formatarReais(venda.total)}</dd>
        </dl>
      </Cartao>

      <Cartao etiqueta="Como pagou" titulo="Pagamento">
        {venda.pagamentos.length === 0 ? (
          <p className="text-tinta-suave">Sem pagamento (venda de valor zero).</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {venda.pagamentos.map((p, n) => (
              <li key={n} className="flex justify-between gap-4 text-tinta">
                <span>{rotuloPagamento(p)}</span>
                <span className="numeros">{formatarReais(p.valor)}</span>
              </li>
            ))}
          </ul>
        )}
      </Cartao>

      {venda.troca && (
        <Cartao etiqueta="Recebido do cliente" titulo="Aparelho na troca">
          <div className="flex flex-col gap-1 text-tinta">
            <Link href={`/estoque/aparelhos/${venda.troca.aparelhoId}`} className="font-semibold text-marca hover:underline">
              {venda.troca.descricao}
            </Link>
            <p className="numeros text-sm text-tinta-suave">
              {[venda.troca.imei && `IMEI ${venda.troca.imei}`, venda.troca.bateria !== null && `Bateria ${venda.troca.bateria}%`]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {venda.troca.estado && <p className="text-sm">Estado: {venda.troca.estado}</p>}
            <p>
              Valor abatido: <span className="numeros font-semibold">{formatarReais(venda.troca.valor)}</span>
            </p>
          </div>
        </Cartao>
      )}

      {dono && venda.lucro !== null && (
        <Cartao etiqueta="Só o Dono vê" titulo="Quanto sobrou">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-tinta sm:max-w-sm">
            <dt className="text-tinta-suave">Total</dt>
            <dd className="numeros text-right">{formatarReais(venda.total)}</dd>
            <dt className="text-tinta-suave">Custo dos itens</dt>
            <dd className="numeros text-right">− {formatarReais(venda.custo ?? 0)}</dd>
            <dt className="font-semibold">Lucro</dt>
            <dd className="numeros text-right text-xl font-bold">{formatarReais(venda.lucro)}</dd>
          </dl>
        </Cartao>
      )}

      {venda.observacao && (
        <Cartao etiqueta="Anotação" titulo="Observação">
          <p className="whitespace-pre-wrap text-tinta">{venda.observacao}</p>
        </Cartao>
      )}

      {dono && !venda.cancelada && (
        <Cartao etiqueta="Só o Dono" titulo="Cancelar venda">
          <CancelarVenda vendaId={venda.id} temTroca={!!venda.troca} />
        </Cartao>
      )}
    </>
  )
}
