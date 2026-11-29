import type { Metadata } from 'next'
import { Cartao } from '@/components/ui/Cartao'
import { TabelaResponsiva } from '@/components/ui/TabelaResponsiva'
import { formatarReais } from '@/lib/dinheiro'
import { formatarDataISO } from '@/lib/formatar'
import { CascaFinanceiro, NavegarMes } from '../_componentes/casca'
import { PagarComissao } from '../_componentes/formularios'
import { carregarComissoes } from '../dados'

export const metadata: Metadata = { title: 'Comissões' }

type Props = { searchParams: Promise<{ mes?: string | string[] }> }

export default function PaginaComissoes({ searchParams }: Props) {
  return (
    <CascaFinanceiro
      atual="/financeiro/comissoes"
      titulo="Comissões"
      sobre="Quanto cada técnico ganhou com as OS entregues no mês, o que já foi pago e o saldo a pagar."
    >
      <Conteudo searchParams={searchParams} />
    </CascaFinanceiro>
  )
}

async function Conteudo({ searchParams }: Props) {
  const { mes } = await searchParams
  const { periodo, tecnicos, pagamentos, podeGravar } = await carregarComissoes(Array.isArray(mes) ? mes[0] : mes)

  return (
    <>
      <NavegarMes base="/financeiro/comissoes" rotulo={periodo.rotulo} anterior={periodo.anterior} proximo={periodo.proximo} />
      {tecnicos.length === 0 ? (
        <p className="rounded-lg border border-dashed border-linha-forte p-6 text-tinta-suave">
          Nenhuma comissão ainda. Ela aparece quando uma OS com técnico (e % de comissão em Configurações) é entregue.
        </p>
      ) : (
        tecnicos.map((t) => (
          <Cartao key={t.membroId} etiqueta="Técnico" titulo={t.nome}>
            <dl className="mb-4 grid grid-cols-3 gap-4">
              {(
                [
                  ['Ganhou no mês', t.devidoPeriodo],
                  ['Pago no mês', t.pagoPeriodo],
                  ['Saldo a pagar', t.saldo],
                ] as const
              ).map(([rotulo, valor]) => (
                <div key={rotulo} className="flex flex-col gap-0.5">
                  <dt className="sobrancelha">{rotulo}</dt>
                  <dd className="numeros text-lg font-semibold text-tinta">{formatarReais(valor)}</dd>
                </div>
              ))}
            </dl>
            {podeGravar && <PagarComissao membroId={t.membroId} nome={t.nome} saldo={t.saldo} />}
          </Cartao>
        ))
      )}
      <Cartao etiqueta="Do mês" titulo="Pagamentos registrados">
        <TabelaResponsiva
          legenda="Pagamentos de comissão do mês"
          linhas={pagamentos}
          chave={(p) => p.id}
          vazio="Nenhum pagamento neste mês."
          colunas={[
            { titulo: 'Data', valor: (p) => <span className="numeros">{formatarDataISO(p.data)}</span> },
            { titulo: 'Técnico', valor: (p) => p.nome },
            { titulo: 'Observação', valor: (p) => p.observacao ?? '—' },
            { titulo: 'Valor', alinhar: 'direita', valor: (p) => <span className="numeros">{formatarReais(p.valor)}</span> },
          ]}
        />
      </Cartao>
    </>
  )
}
