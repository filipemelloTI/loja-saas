import type { Metadata } from 'next'
import { Cartao } from '@/components/ui/Cartao'
import { Selo } from '@/components/ui/Selo'
import { CascaFornecedores } from '../_componentes/casca'
import { FormularioFornecedor } from '../_componentes/formularios'
import { carregarCadastro } from '../dados'

export const metadata: Metadata = { title: 'Cadastro de fornecedores' }

export default function PaginaCadastro() {
  return (
    <CascaFornecedores
      atual="/fornecedores/cadastro"
      titulo="Cadastro de fornecedores"
      sobre="O mesmo cadastro usado nas compras do Estoque. Os telefones servirão para receber as listas pelo WhatsApp."
    >
      <Conteudo />
    </CascaFornecedores>
  )
}

async function Conteudo() {
  const { fornecedores, podeGravar } = await carregarCadastro()
  if (!podeGravar) return <p className="text-tinta-suave">Só o Dono cadastra fornecedores.</p>
  return (
    <>
      <Cartao etiqueta="Novo" titulo="Cadastrar fornecedor">
        <FormularioFornecedor fornecedor={null} />
      </Cartao>
      <Cartao etiqueta={`${fornecedores.length} cadastrados`} titulo="Fornecedores">
        {fornecedores.length === 0 ? (
          <p className="text-tinta-suave">Nenhum fornecedor ainda.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-linha">
            {fornecedores.map((f) => (
              <li key={f.id} className="flex flex-col gap-2 py-4">
                {!f.ativo && (
                  <span>
                    <Selo>Inativo</Selo>
                  </span>
                )}
                <FormularioFornecedor fornecedor={f} />
              </li>
            ))}
          </ul>
        )}
      </Cartao>
    </>
  )
}
