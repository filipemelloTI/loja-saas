import Link from 'next/link'
import { Selo } from '@/components/ui/Selo'
import { TabelaResponsiva } from '@/components/ui/TabelaResponsiva'
import { formatarReais } from '@/lib/dinheiro'
import { formatarDataHora } from '@/lib/formatar'
import { ROTULO_MOTIVO, type Movimento } from '@/lib/estoque'

/** Histórico de entradas e saídas (spec §9.4). Custo só aparece para o Dono. */
export function Historico({ movimentos, dono, comItem = false }: { movimentos: Movimento[]; dono: boolean; comItem?: boolean }) {
  return (
    <TabelaResponsiva
      legenda="Histórico de movimentações"
      linhas={movimentos}
      chave={(m) => m.id}
      vazio="Nenhuma movimentação ainda."
      colunas={[
        { titulo: 'Quando', valor: (m) => <span className="numeros">{formatarDataHora(m.criadoEm)}</span> },
        ...(comItem
          ? [
              {
                titulo: 'Item',
                valor: (m: Movimento) => {
                  const href = m.itemId ? `/estoque/itens/${m.itemId}` : `/estoque/aparelhos/${m.aparelhoId}`
                  return (
                    <Link href={href} className="text-marca-forte underline-offset-4 hover:underline">
                      {m.descricao}
                    </Link>
                  )
                },
              },
            ]
          : []),
        {
          titulo: 'Movimento',
          valor: (m) => (
            <span className="inline-flex flex-wrap items-center gap-2">
              <Selo tom={m.direcao === 'entrada' ? 'info' : 'neutro'}>{m.direcao === 'entrada' ? 'Entrada' : 'Saída'}</Selo>
              {ROTULO_MOTIVO[m.motivo]}
            </span>
          ),
        },
        {
          titulo: 'Qtd.',
          alinhar: 'direita',
          valor: (m) => <span className="numeros">{m.direcao === 'entrada' ? `+${m.quantidade}` : `−${m.quantidade}`}</span>,
        },
        ...(dono
          ? [
              {
                titulo: 'Custo unit.',
                alinhar: 'direita' as const,
                valor: (m: Movimento) => <span className="numeros">{m.custoUnitario === null ? '—' : formatarReais(m.custoUnitario)}</span>,
              },
            ]
          : []),
        { titulo: 'Quem', valor: (m) => m.quem ?? '—' },
        { titulo: 'Observação', valor: (m) => m.observacao ?? '—' },
      ]}
    />
  )
}
