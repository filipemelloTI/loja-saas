import type { Metadata } from 'next'
import { Cartao } from '@/components/ui/Cartao'
import { CascaFornecedores } from '../_componentes/casca'
import { DePara } from '../_componentes/formularios'
import { carregarDePara } from '../dados'

export const metadata: Metadata = { title: 'DePara' }

export default function PaginaDePara() {
  return (
    <CascaFornecedores
      atual="/fornecedores/depara"
      titulo="DePara"
      sobre="Cada fornecedor escreve o modelo de um jeito. Dê o mesmo nome padronizado aos apelidos do mesmo produto: a matriz junta na hora."
    >
      <Conteudo />
    </CascaFornecedores>
  )
}

async function Conteudo() {
  const { regras, pendentes, produtos, podeGravar } = await carregarDePara()
  return (
    <Cartao>
      {podeGravar ? <DePara regras={regras} pendentes={pendentes} produtos={produtos} /> : <p className="text-tinta-suave">Só o Dono edita o DePara.</p>}
    </Cartao>
  )
}
