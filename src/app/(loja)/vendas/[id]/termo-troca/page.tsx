import { Suspense } from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { AreaProtegida } from '@/components/AreaProtegida'
import { Roda } from '@/components/ui/Botao'
import { formatarReais } from '@/lib/dinheiro'
import { formatarDataHora, formatarTelefone } from '@/lib/formatar'
import { Documento, lerFormato } from '../../../servico/_componentes/documento'
import { carregarParaRecibo, carregarVenda } from '../../dados'

export const metadata: Metadata = { title: 'Termo de recebimento' }

type Props = PageProps<'/vendas/[id]/termo-troca'>

export default function PaginaTermoTroca({ params, searchParams }: Props) {
  return (
    <AreaProtegida area="vendas">
      <Suspense
        fallback={
          <p role="status" className="flex items-center gap-2 text-tinta-suave">
            <Roda /> Carregando…
          </p>
        }
      >
        <Termo params={params} searchParams={searchParams} />
      </Suspense>
    </AreaProtegida>
  )
}

/** Termo de recebimento do aparelho da troca (spec §10.2): o cliente declara ser o dono e a origem lícita. */
async function Termo({ params, searchParams }: Pick<Props, 'params' | 'searchParams'>) {
  const [{ id }, busca] = await Promise.all([params, searchParams])
  const formato = lerFormato(busca.formato)
  const [{ venda, loja }, dadosLoja] = await Promise.all([carregarVenda(id), carregarParaRecibo()])
  if (!venda?.troca || !venda.cliente) notFound()
  const estreito = formato === '80mm'
  const t = venda.troca

  const campos: [string, string | null][] = [
    ['Aparelho', t.descricao],
    ['IMEI / série', t.imei],
    ['Bateria', t.bateria === null ? null : `${t.bateria}%`],
    ['Estado', t.estado],
    ['Valor da avaliação', formatarReais(t.valor)],
  ]

  return (
    <Documento
      voltar={{ href: `/vendas/${id}`, rotulo: `Venda Nº ${venda.numero}` }}
      formato={formato}
      papel={estreito ? 'size: 80mm auto; margin: 2mm;' : 'size: A4; margin: 12mm;'}
      outros={[
        estreito
          ? { href: `/vendas/${id}/termo-troca?formato=a4`, rotulo: 'Ver em A4' }
          : { href: `/vendas/${id}/termo-troca?formato=80mm`, rotulo: 'Ver em 80 mm' },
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
        <h1 className={`font-titulo font-bold ${estreito ? 'text-lg' : 'text-xl'}`}>Termo de recebimento de aparelho</h1>
        <p className="numeros text-folha-suave">
          Venda Nº {venda.numero} · {formatarDataHora(venda.criadoEm)}
        </p>
      </div>

      <p className="mt-3">
        <span className="font-semibold">Cliente: </span>
        {venda.cliente.nome} · {formatarTelefone(venda.cliente.telefone)}
      </p>

      <dl className="mt-3 flex flex-col gap-1.5">
        {campos
          .filter(([, v]) => v)
          .map(([rotulo, valor]) => (
            <div key={rotulo} className={estreito ? 'flex flex-col' : 'grid grid-cols-[10rem_1fr] gap-x-3'}>
              <dt className="font-semibold">{rotulo}</dt>
              <dd className="break-words">{valor}</dd>
            </div>
          ))}
      </dl>

      <section className="mt-4 flex flex-col gap-2 border-t border-folha-linha pt-3">
        <h2 className="font-semibold">Declaração</h2>
        <p>
          Eu, {venda.cliente.nome}, declaro que sou o legítimo proprietário do aparelho descrito acima, que ele tem origem lícita e não é
          produto de furto, roubo ou qualquer outro crime, e que o entrego a {loja} como parte do pagamento da venda nº {venda.numero}, pelo
          valor de {formatarReais(t.valor)}. Declaro também que retirei do aparelho minhas contas e dados pessoais, e que conferi o estado
          descrito.
        </p>
      </section>

      <div className={`mt-10 grid gap-8 text-center ${estreito ? '' : 'grid-cols-2'}`}>
        <div className="border-t border-sobre-folha pt-1">{loja}</div>
        <div className="border-t border-sobre-folha pt-1">{venda.cliente.nome}</div>
      </div>
    </Documento>
  )
}
