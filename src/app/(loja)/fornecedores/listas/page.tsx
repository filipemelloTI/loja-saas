import type { Metadata } from 'next'
import { Cartao } from '@/components/ui/Cartao'
import { Selo } from '@/components/ui/Selo'
import { TabelaResponsiva } from '@/components/ui/TabelaResponsiva'
import { formatarDataHora } from '@/lib/formatar'
import { CascaFornecedores } from '../_componentes/casca'
import { ResolverErro } from '../_componentes/formularios'
import { carregarListasEErros } from '../dados'

export const metadata: Metadata = { title: 'Listas e erros' }

export default function PaginaListas() {
  return (
    <CascaFornecedores
      atual="/fornecedores/listas"
      titulo="Listas e erros"
      sobre="Histórico das listas recebidas e os trechos que o sistema não conseguiu ler, com o texto original."
    >
      <Conteudo />
    </CascaFornecedores>
  )
}

async function Conteudo() {
  const { listas, erros, podeGravar } = await carregarListasEErros()
  return (
    <>
      <Cartao etiqueta="Das listas atuais" titulo={`Trechos não lidos (${erros.length})`}>
        {erros.length === 0 ? (
          <p className="text-tinta-suave">Nenhum trecho pendente.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-linha">
            {erros.map((e) => (
              <li key={e.id} className="flex flex-col gap-2 py-3">
                <p className="text-sm text-tinta-suave">
                  <span className="font-semibold text-tinta">{e.fornecedor}</span> · {formatarDataHora(e.recebidaEm)} · {e.motivo}
                </p>
                <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-superficie-2 p-3 font-mono text-sm text-tinta">{e.texto}</pre>
                {podeGravar && <ResolverErro id={e.id} />}
              </li>
            ))}
          </ul>
        )}
      </Cartao>

      <TabelaResponsiva
        legenda="Listas recebidas"
        linhas={listas}
        chave={(l) => l.id}
        vazio="Nenhuma lista ainda."
        colunas={[
          { titulo: 'Fornecedor', valor: (l) => l.fornecedor },
          { titulo: 'Recebida', valor: (l) => <span className="numeros">{formatarDataHora(l.recebidaEm)}</span> },
          { titulo: 'Situação', valor: (l) => (l.ativa ? <Selo tom="info">Na matriz</Selo> : <Selo>Substituída</Selo>) },
          { titulo: 'Preços', alinhar: 'direita', valor: (l) => <span className="numeros">{l.itens}</span> },
          { titulo: 'Não lidos', alinhar: 'direita', valor: (l) => <span className="numeros">{l.erros}</span> },
        ]}
      />
    </>
  )
}
