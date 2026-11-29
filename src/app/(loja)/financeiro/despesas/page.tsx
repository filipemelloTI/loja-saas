import type { Metadata } from 'next'
import { Cartao } from '@/components/ui/Cartao'
import { TabelaResponsiva } from '@/components/ui/TabelaResponsiva'
import { formatarReais } from '@/lib/dinheiro'
import { formatarDataISO } from '@/lib/formatar'
import { CascaFinanceiro, NavegarMes } from '../_componentes/casca'
import { NovaDespesa, RemoverDespesa } from '../_componentes/formularios'
import { carregarDespesas } from '../dados'

export const metadata: Metadata = { title: 'Despesas' }

type Props = { searchParams: Promise<{ mes?: string | string[] }> }

export default function PaginaDespesas({ searchParams }: Props) {
  return (
    <CascaFinanceiro atual="/financeiro/despesas" titulo="Despesas" sobre="Contas fixas e variáveis da loja (aluguel, luz, internet). Contam no mês da data lançada.">
      <Conteudo searchParams={searchParams} />
    </CascaFinanceiro>
  )
}

async function Conteudo({ searchParams }: Props) {
  const { mes } = await searchParams
  const { periodo, despesas, podeGravar } = await carregarDespesas(Array.isArray(mes) ? mes[0] : mes)
  const total = despesas.reduce((s, d) => s + Math.round(d.valor * 100), 0) / 100
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
  const dataPadrao = hoje.startsWith(periodo.mes) ? hoje : periodo.inicio

  return (
    <>
      <NavegarMes base="/financeiro/despesas" rotulo={periodo.rotulo} anterior={periodo.anterior} proximo={periodo.proximo} />
      {podeGravar && (
        <Cartao etiqueta="Nova" titulo="Lançar despesa">
          <NovaDespesa key={periodo.mes} dataPadrao={dataPadrao} />
        </Cartao>
      )}
      <Cartao etiqueta={`Total ${formatarReais(total)}`} titulo="Despesas do mês">
        <TabelaResponsiva
          legenda="Despesas do mês"
          linhas={despesas}
          chave={(d) => d.id}
          vazio="Nenhuma despesa lançada neste mês."
          colunas={[
            { titulo: 'Data', valor: (d) => <span className="numeros">{formatarDataISO(d.data)}</span> },
            { titulo: 'Descrição', valor: (d) => d.descricao },
            { titulo: 'Tipo', valor: (d) => (d.categoria === 'fixa' ? 'Fixa' : 'Variável') },
            { titulo: 'Valor', alinhar: 'direita', valor: (d) => <span className="numeros">{formatarReais(d.valor)}</span> },
            ...(podeGravar ? [{ titulo: ' ', alinhar: 'direita' as const, valor: (d: (typeof despesas)[number]) => <RemoverDespesa id={d.id} descricao={d.descricao} /> }] : []),
          ]}
        />
      </Cartao>
    </>
  )
}
