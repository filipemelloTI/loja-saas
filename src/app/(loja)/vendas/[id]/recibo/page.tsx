import { Suspense } from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { AreaProtegida } from '@/components/AreaProtegida'
import { Roda } from '@/components/ui/Botao'
import { formatarReais } from '@/lib/dinheiro'
import { formatarDataHora, formatarTelefone } from '@/lib/formatar'
import { rotuloPagamento, textoGarantia } from '@/lib/vendas'
import { Documento, lerFormato } from '../../../servico/_componentes/documento'
import { carregarParaRecibo, carregarVenda } from '../../dados'

export const metadata: Metadata = { title: 'Recibo da venda' }

type Props = PageProps<'/vendas/[id]/recibo'>

export default function PaginaRecibo({ params, searchParams }: Props) {
  return (
    <AreaProtegida area="vendas">
      <Suspense
        fallback={
          <p role="status" className="flex items-center gap-2 text-tinta-suave">
            <Roda /> Carregando…
          </p>
        }
      >
        <Recibo params={params} searchParams={searchParams} />
      </Suspense>
    </AreaProtegida>
  )
}

/** Recibo com termo de garantia de venda (spec §10.1). Nunca mostra custo. */
async function Recibo({ params, searchParams }: Pick<Props, 'params' | 'searchParams'>) {
  const [{ id }, busca] = await Promise.all([params, searchParams])
  const formato = lerFormato(busca.formato)
  const [{ venda, loja }, dadosLoja] = await Promise.all([carregarVenda(id), carregarParaRecibo()])
  if (!venda) notFound()
  const estreito = formato === '80mm'
  const comGarantia = venda.itens.filter((i) => i.garantiaDias > 0)

  return (
    <Documento
      voltar={{ href: `/vendas/${id}`, rotulo: `Venda Nº ${venda.numero}` }}
      formato={formato}
      papel={estreito ? 'size: 80mm auto; margin: 2mm;' : 'size: A4; margin: 12mm;'}
      outros={[
        estreito
          ? { href: `/vendas/${id}/recibo?formato=a4`, rotulo: 'Ver em A4' }
          : { href: `/vendas/${id}/recibo?formato=80mm`, rotulo: 'Ver em 80 mm' },
      ]}
    >
      <header className={`flex flex-col gap-0.5 border-b border-folha-linha pb-3 ${estreito ? 'items-center text-center' : ''}`}>
        <p className={`font-titulo font-bold ${estreito ? 'text-base' : 'text-2xl'}`}>{loja}</p>
        <p className="text-folha-suave">
          {[dadosLoja.cnpj && `CNPJ ${dadosLoja.cnpj}`, dadosLoja.endereco, dadosLoja.telefone && formatarTelefone(dadosLoja.telefone)]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </header>

      <div className={`mt-3 flex flex-wrap items-baseline justify-between gap-2 ${estreito ? 'flex-col items-center' : ''}`}>
        <h1 className={`font-titulo font-bold ${estreito ? 'text-lg' : 'text-xl'}`}>
          Recibo de venda <span className="numeros">Nº {venda.numero}</span>
        </h1>
        <p className="numeros text-folha-suave">{formatarDataHora(venda.criadoEm)}</p>
      </div>

      <p className="mt-2">
        <span className="font-semibold">Cliente: </span>
        {venda.cliente ? `${venda.cliente.nome} · ${formatarTelefone(venda.cliente.telefone)}` : 'Consumidor no balcão'}
      </p>

      <table className="mt-3 w-full border-collapse">
        <thead>
          <tr className="border-b border-folha-linha text-left">
            <th className="py-1 font-semibold">Item</th>
            <th className="py-1 text-right font-semibold">Valor</th>
          </tr>
        </thead>
        <tbody>
          {venda.itens.map((i) => (
            <tr key={i.id} className="border-b border-folha-linha align-top">
              <td className="py-1 pr-2">
                {i.descricao}
                <span className="numeros block text-folha-suave">
                  {i.quantidade} × {formatarReais(i.precoUnitario)}
                </span>
              </td>
              <td className="numeros py-1 text-right">{formatarReais(i.quantidade * i.precoUnitario)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="mt-2 ml-auto grid w-full max-w-xs grid-cols-[1fr_auto] gap-x-4">
        {venda.desconto > 0 && (
          <>
            <dt>Subtotal</dt>
            <dd className="numeros text-right">{formatarReais(venda.subtotal)}</dd>
            <dt>Desconto</dt>
            <dd className="numeros text-right">− {formatarReais(venda.desconto)}</dd>
          </>
        )}
        <dt className="font-bold">Total</dt>
        <dd className="numeros text-right font-bold">{formatarReais(venda.total)}</dd>
        {venda.pagamentos.map((p, n) => (
          <div key={n} className="contents text-folha-suave">
            <dt>{rotuloPagamento(p)}</dt>
            <dd className="numeros text-right">{formatarReais(p.valor)}</dd>
          </div>
        ))}
      </dl>

      {comGarantia.length > 0 && (
        <section className="mt-4 flex flex-col gap-1 border-t border-folha-linha pt-3">
          <h2 className="font-semibold">Termo de garantia</h2>
          <ul className="list-disc pl-5">
            {comGarantia.map((i) => (
              <li key={i.id}>
                {i.descricao}: <span className="font-semibold">{textoGarantia(i.garantiaDias)}</span> a partir desta data.
              </li>
            ))}
          </ul>
          {dadosLoja.condicoes.length > 0 && (
            <>
              <p className="mt-1 font-semibold">A garantia não cobre:</p>
              <ul className="list-disc pl-5 text-folha-suave">
                {dadosLoja.condicoes.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {dadosLoja.textoTermos && <p className="mt-4 whitespace-pre-wrap border-t border-folha-linha pt-3 text-folha-suave">{dadosLoja.textoTermos}</p>}

      <div className={`mt-10 grid gap-8 text-center ${estreito ? '' : 'grid-cols-2'}`}>
        <div className="border-t border-sobre-folha pt-1">{loja}</div>
        <div className="border-t border-sobre-folha pt-1">{venda.cliente?.nome ?? 'Cliente'}</div>
      </div>
    </Documento>
  )
}
