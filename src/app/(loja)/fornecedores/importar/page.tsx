import type { Metadata } from 'next'
import { Cartao } from '@/components/ui/Cartao'
import { CascaFornecedores } from '../_componentes/casca'
import { ImportarPlanilha } from '../_componentes/importar'
import { carregarCadastro } from '../dados'

export const metadata: Metadata = { title: 'Importar planilha' }

export default function PaginaImportar() {
  return (
    <CascaFornecedores
      atual="/fornecedores/importar"
      titulo="Importar planilha"
      sobre="Traga os fornecedores e as regras de DePara da planilha que você já usava. Pode repetir: quem já existe é atualizado, não duplicado."
    >
      <Conteudo />
    </CascaFornecedores>
  )
}

async function Conteudo() {
  const { podeGravar } = await carregarCadastro()
  return <Cartao>{podeGravar ? <ImportarPlanilha /> : <p className="text-tinta-suave">Só o Dono importa a planilha.</p>}</Cartao>
}
