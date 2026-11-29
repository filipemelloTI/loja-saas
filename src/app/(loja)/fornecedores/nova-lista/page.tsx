import type { Metadata } from 'next'
import { Cartao } from '@/components/ui/Cartao'
import { CascaFornecedores } from '../_componentes/casca'
import { ColarLista } from '../_componentes/formularios'
import { carregarParaNovaLista } from '../dados'

export const metadata: Metadata = { title: 'Colar lista' }

export default function PaginaNovaLista() {
  return (
    <CascaFornecedores
      atual="/fornecedores/nova-lista"
      titulo="Colar lista"
      sobre="Copie a mensagem do fornecedor no WhatsApp e cole aqui. O sistema separa modelo, cor, preço, região e condição."
    >
      <Conteudo />
    </CascaFornecedores>
  )
}

async function Conteudo() {
  const { fornecedores, podeGravar } = await carregarParaNovaLista()
  return <Cartao>{podeGravar ? <ColarLista fornecedores={fornecedores} /> : <p className="text-tinta-suave">Só o Dono registra listas.</p>}</Cartao>
}
