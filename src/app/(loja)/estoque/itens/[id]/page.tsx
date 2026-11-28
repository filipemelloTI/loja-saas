import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Cartao } from '@/components/ui/Cartao'
import { Selo } from '@/components/ui/Selo'
import { formatarReais } from '@/lib/dinheiro'
import { repor, ROTULO_TIPO_ITEM } from '@/lib/estoque'
import { FormularioItem, Saida } from '../../_componentes/formularios'
import { Historico } from '../../_componentes/historico'
import { PaginaEstoque } from '../../_componentes/pagina'
import { carregarItem } from '../../dados'

export const metadata: Metadata = { title: 'Item do estoque' }

type Props = PageProps<'/estoque/itens/[id]'>

export default function PaginaItem({ params }: Props) {
  return (
    <PaginaEstoque>
      <Conteudo params={params} />
    </PaginaEstoque>
  )
}

async function Conteudo({ params }: Pick<Props, 'params'>) {
  const { id } = await params
  const { item, movimentos, perfil, podeGravar } = await carregarItem(id)
  if (!item) notFound()
  const dono = perfil === 'dono'

  return (
    <>
      <div className="flex flex-col gap-2">
        <p className="sobrancelha">{ROTULO_TIPO_ITEM[item.tipo]}</p>
        <h1 className="font-titulo text-3xl font-bold tracking-tight">{item.nome}</h1>
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-tinta">
            Em estoque: <strong className="numeros text-xl">{item.quantidade}</strong>
          </p>
          {repor(item) && <Selo tom="aviso">Repor</Selo>}
          {!item.ativo && <Selo>Inativo</Selo>}
        </div>
        {dono && item.custoMedio !== null && (
          <p className="text-tinta-suave">
            Custo médio: <span className="numeros">{formatarReais(item.custoMedio)}</span>
          </p>
        )}
      </div>

      {podeGravar && (
        <Cartao titulo="Cadastro" etiqueta="Dados do item">
          <FormularioItem item={item} bloqueado={false} />
        </Cartao>
      )}
      {podeGravar && (
        <Cartao titulo="Dar saída" etiqueta="Perda, devolução ou ajuste">
          <Saida itemId={item.id} saldo={item.quantidade} />
        </Cartao>
      )}
      <Cartao titulo="Histórico" etiqueta="Entradas e saídas">
        <Historico movimentos={movimentos} dono={dono} />
      </Cartao>
    </>
  )
}
