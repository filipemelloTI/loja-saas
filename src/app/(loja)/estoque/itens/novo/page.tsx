import type { Metadata } from 'next'
import { Cartao } from '@/components/ui/Cartao'
import { FormularioItem } from '../../_componentes/formularios'
import { PaginaEstoque } from '../../_componentes/pagina'
import { carregarEstoque } from '../../dados'

export const metadata: Metadata = { title: 'Novo item' }

export default function PaginaNovoItem() {
  return (
    <PaginaEstoque>
      <Conteudo />
    </PaginaEstoque>
  )
}

async function Conteudo() {
  const { podeGravar } = await carregarEstoque()
  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="font-titulo text-3xl font-bold tracking-tight">Novo item</h1>
        <p className="max-w-prose text-tinta-suave">
          Cadastre a peça ou o acessório. A quantidade e o custo entram depois, em “Registrar entrada”.
        </p>
      </div>
      <Cartao>
        {podeGravar ? <FormularioItem item={null} bloqueado={false} /> : <p className="text-tinta-suave">Só o Dono cadastra itens.</p>}
      </Cartao>
    </>
  )
}
