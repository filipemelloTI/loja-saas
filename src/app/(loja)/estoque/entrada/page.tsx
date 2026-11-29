import type { Metadata } from 'next'
import { Cartao } from '@/components/ui/Cartao'
import { lerCompra } from '@/lib/listas/comprar'
import { FormularioEntrada } from '../_componentes/entrada'
import { PaginaEstoque } from '../_componentes/pagina'
import { carregarParaEntrada } from '../dados'

export const metadata: Metadata = { title: 'Registrar entrada' }

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

export default function PaginaEntrada({ searchParams }: Props) {
  return (
    <PaginaEstoque>
      <Conteudo searchParams={searchParams} />
    </PaginaEstoque>
  )
}

async function Conteudo({ searchParams }: Props) {
  const [{ itens, fornecedores, formas, podeGravar }, busca] = await Promise.all([carregarParaEntrada(), searchParams])
  // Vindo de "Comprar deste fornecedor" na matriz: só vale se o fornecedor é desta loja e está ativo.
  const lida = lerCompra(busca)
  const compra = lida && fornecedores.some((f) => f.id === lida.fornecedorId) ? lida : null
  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="font-titulo text-3xl font-bold tracking-tight">Registrar entrada</h1>
        <p className="max-w-prose text-tinta-suave">
          {compra
            ? 'Compra vinda da matriz de fornecedores. Confira quantidade, IMEI e preço antes de registrar.'
            : 'Lance tudo o que chegou de uma vez. O custo médio das peças se atualiza sozinho.'}
        </p>
      </div>
      <Cartao>
        {podeGravar ? (
          <FormularioEntrada itens={itens} fornecedores={fornecedores} formas={formas} compra={compra} />
        ) : (
          <p className="text-tinta-suave">Só o Dono registra entrada de estoque.</p>
        )}
      </Cartao>
    </>
  )
}
