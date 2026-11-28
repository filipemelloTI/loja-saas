import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Cartao } from '@/components/ui/Cartao'
import { Selo } from '@/components/ui/Selo'
import { formatarReais } from '@/lib/dinheiro'
import { formatarData } from '@/lib/formatar'
import { descreverAparelho, emEstoque, parado } from '@/lib/estoque'
import { FormularioAparelho, Saida } from '../../_componentes/formularios'
import { Historico } from '../../_componentes/historico'
import { SeloSituacao } from '../../_componentes/lista'
import { PaginaEstoque } from '../../_componentes/pagina'
import { carregarAparelho } from '../../dados'

export const metadata: Metadata = { title: 'Aparelho do estoque' }

type Props = PageProps<'/estoque/aparelhos/[id]'>

export default function PaginaAparelho({ params }: Props) {
  return (
    <PaginaEstoque voltar={{ href: '/estoque?aba=aparelhos', rotulo: 'Aparelhos' }}>
      <Conteudo params={params} />
    </PaginaEstoque>
  )
}

async function Conteudo({ params }: Pick<Props, 'params'>) {
  const { id } = await params
  const { aparelho, movimentos, perfil, podeGravar } = await carregarAparelho(id)
  if (!aparelho) notFound()
  const dono = perfil === 'dono'
  const ativo = emEstoque(aparelho)

  const ficha: [string, string | null][] = [
    ['Condição', aparelho.condicao === 'novo' ? 'Novo' : 'Seminovo'],
    ['IMEI / série', aparelho.imei],
    ['Bateria', aparelho.bateria === null ? null : `${aparelho.bateria}%`],
    ['Entrada', formatarData(aparelho.entradaEm)],
    ['Preço de venda', aparelho.precoVenda === null ? null : formatarReais(aparelho.precoVenda)],
    ...(dono ? ([['Custo', aparelho.custo === null ? null : formatarReais(aparelho.custo)]] as [string, string | null][]) : []),
    ['Observação', aparelho.observacao],
  ]

  return (
    <>
      <div className="flex flex-col gap-2">
        <p className="sobrancelha">Aparelho</p>
        <h1 className="font-titulo text-3xl font-bold tracking-tight">{descreverAparelho(aparelho)}</h1>
        <div className="flex flex-wrap gap-2">
          <SeloSituacao situacao={aparelho.situacao} />
          {parado(aparelho) && <Selo tom="aviso">Parado há mais de 30 dias</Selo>}
        </div>
      </div>

      <Cartao titulo="Ficha" etiqueta="Dados do aparelho">
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {ficha.map(([rotulo, valor]) => (
            <div key={rotulo} className="flex flex-col gap-0.5">
              <dt className="sobrancelha">{rotulo}</dt>
              <dd className="numeros break-words text-tinta">{valor ?? '—'}</dd>
            </div>
          ))}
        </dl>
      </Cartao>

      {podeGravar && ativo && (
        <Cartao titulo="Editar" etiqueta="Dados e situação">
          <FormularioAparelho aparelho={aparelho} bloqueado={false} />
        </Cartao>
      )}
      {podeGravar && ativo && (
        <Cartao titulo="Dar baixa" etiqueta="Perda, devolução ou ajuste">
          <Saida aparelhoId={aparelho.id} saldo={1} />
        </Cartao>
      )}
      <Cartao titulo="Histórico" etiqueta="Entradas e saídas">
        <Historico movimentos={movimentos} dono={dono} />
      </Cartao>
    </>
  )
}
