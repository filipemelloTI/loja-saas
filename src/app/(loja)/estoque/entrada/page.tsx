import type { Metadata } from 'next'
import { Cartao } from '@/components/ui/Cartao'
import { FormularioEntrada } from '../_componentes/entrada'
import { PaginaEstoque } from '../_componentes/pagina'
import { carregarParaEntrada } from '../dados'

export const metadata: Metadata = { title: 'Registrar entrada' }

export default function PaginaEntrada() {
  return (
    <PaginaEstoque>
      <Conteudo />
    </PaginaEstoque>
  )
}

async function Conteudo() {
  const { itens, fornecedores, formas, podeGravar } = await carregarParaEntrada()
  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="font-titulo text-3xl font-bold tracking-tight">Registrar entrada</h1>
        <p className="max-w-prose text-tinta-suave">
          Lance tudo o que chegou de uma vez. O custo médio das peças se atualiza sozinho.
        </p>
      </div>
      <Cartao>
        {podeGravar ? (
          <FormularioEntrada itens={itens} fornecedores={fornecedores} formas={formas} />
        ) : (
          <p className="text-tinta-suave">Só o Dono registra entrada de estoque.</p>
        )}
      </Cartao>
    </>
  )
}
