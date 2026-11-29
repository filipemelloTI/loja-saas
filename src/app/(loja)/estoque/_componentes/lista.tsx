import Link from 'next/link'
import { classesBotao } from '@/components/ui/Botao'
import { Selo } from '@/components/ui/Selo'
import { TabelaResponsiva } from '@/components/ui/TabelaResponsiva'
import { formatarReais } from '@/lib/dinheiro'
import { formatarData } from '@/lib/formatar'
import {
  descreverAparelho,
  parado,
  repor,
  ROTULO_SITUACAO,
  ROTULO_TIPO_ITEM,
  type Aparelho,
  type ItemEstoque,
  type SituacaoAparelho,
} from '@/lib/estoque'
import { CAIXA } from './comum'

export type Aba = 'itens' | 'aparelhos' | 'movimentos'

const ABAS: { aba: Aba; rotulo: string }[] = [
  { aba: 'itens', rotulo: 'Peças e acessórios' },
  { aba: 'aparelhos', rotulo: 'Aparelhos' },
  { aba: 'movimentos', rotulo: 'Movimentações' },
]


const TOM_SITUACAO: Record<SituacaoAparelho, 'neutro' | 'info' | 'aviso' | 'perigo'> = {
  em_preparacao: 'aviso',
  disponivel: 'info',
  reservado: 'neutro',
  vendido: 'neutro',
  baixado: 'perigo',
}

export function SeloSituacao({ situacao }: { situacao: SituacaoAparelho }) {
  return <Selo tom={TOM_SITUACAO[situacao]}>{ROTULO_SITUACAO[situacao]}</Selo>
}

const dinheiro = (v: number | null) => (v === null ? '—' : formatarReais(v))

export function Abas({ atual, q }: { atual: Aba; q: string }) {
  return (
    <nav aria-label="Partes do estoque" className="flex flex-wrap gap-2 border-b border-linha">
      {ABAS.map(({ aba, rotulo }) => {
        const params = new URLSearchParams({ aba })
        if (q && aba !== 'movimentos') params.set('q', q)
        return (
          <Link
            key={aba}
            href={`/estoque?${params}`}
            aria-current={aba === atual ? 'page' : undefined}
            className={`-mb-px inline-flex min-h-11 items-center border-b-2 px-3 font-semibold ${
              aba === atual ? 'border-marca text-tinta' : 'border-transparent text-tinta-suave hover:text-tinta'
            }`}
          >
            {rotulo}
          </Link>
        )
      })}
    </nav>
  )
}

/** Busca sem JavaScript: um formulário GET que mantém a aba. */
export function Busca({ aba, q }: { aba: Aba; q: string }) {
  return (
    <form action="/estoque" role="search" className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="aba" value={aba} />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <label htmlFor="busca-estoque" className="text-sm font-semibold text-tinta">
          {aba === 'aparelhos' ? 'Buscar por modelo, cor ou IMEI' : 'Buscar pelo nome'}
        </label>
        <input id="busca-estoque" name="q" type="search" defaultValue={q} className={CAIXA} />
      </div>
      <button type="submit" className={classesBotao('secundario')}>
        Buscar
      </button>
    </form>
  )
}

export function ListaItens({
  itens,
  dono,
  podeGravar,
  filtrado,
}: {
  itens: ItemEstoque[]
  dono: boolean
  podeGravar: boolean
  filtrado: boolean
}) {
  return (
    <TabelaResponsiva
      legenda="Peças e acessórios"
      linhas={itens}
      chave={(i) => i.id}
      vazio={
        filtrado
          ? 'Nenhum item com esse nome.'
          : podeGravar
            ? 'Nenhuma peça ou acessório ainda. Toque em “Registrar entrada” para lançar o que já tem na loja.'
            : 'Nenhuma peça ou acessório cadastrado.'
      }
      colunas={[
        {
          titulo: 'Item',
          valor: (i) => (
            <Link href={`/estoque/itens/${i.id}`} className="text-marca-forte underline-offset-4 hover:underline">
              {i.nome}
            </Link>
          ),
        },
        { titulo: 'Tipo', valor: (i) => ROTULO_TIPO_ITEM[i.tipo] },
        {
          titulo: 'Em estoque',
          alinhar: 'direita',
          valor: (i) => (
            <span className="inline-flex flex-wrap items-center justify-end gap-2">
              <span className="numeros">{i.quantidade}</span>
              {repor(i) && <Selo tom="aviso">Repor</Selo>}
              {!i.ativo && <Selo>Inativo</Selo>}
            </span>
          ),
        },
        { titulo: 'Mínimo', alinhar: 'direita', valor: (i) => <span className="numeros">{i.estoqueMinimo || '—'}</span> },
        ...(dono
          ? [{ titulo: 'Custo médio', alinhar: 'direita' as const, valor: (i: ItemEstoque) => <span className="numeros">{dinheiro(i.custoMedio)}</span> }]
          : []),
        { titulo: 'Preço de venda', alinhar: 'direita', valor: (i) => <span className="numeros">{dinheiro(i.precoVenda)}</span> },
      ]}
    />
  )
}

export function ListaAparelhos({
  aparelhos,
  dono,
  podeGravar,
  filtrado,
}: {
  aparelhos: Aparelho[]
  dono: boolean
  podeGravar: boolean
  filtrado: boolean
}) {
  return (
    <TabelaResponsiva
      legenda="Aparelhos em estoque"
      linhas={aparelhos}
      chave={(a) => a.id}
      vazio={
        filtrado
          ? 'Nenhum aparelho encontrado.'
          : podeGravar
            ? 'Nenhum aparelho em estoque. Toque em “Registrar entrada” para lançar o primeiro.'
            : 'Nenhum aparelho em estoque.'
      }
      colunas={[
        {
          titulo: 'Aparelho',
          valor: (a) => (
            <Link href={`/estoque/aparelhos/${a.id}`} className="text-marca-forte underline-offset-4 hover:underline">
              {descreverAparelho(a)}
            </Link>
          ),
        },
        { titulo: 'Condição', valor: (a) => (a.condicao === 'novo' ? 'Novo' : 'Seminovo') },
        { titulo: 'IMEI', valor: (a) => <span className="numeros">{a.imei ?? '—'}</span> },
        {
          titulo: 'Situação',
          valor: (a) => (
            <span className="inline-flex flex-wrap gap-2">
              <SeloSituacao situacao={a.situacao} />
              {parado(a) && <Selo tom="aviso">Parado</Selo>}
            </span>
          ),
        },
        { titulo: 'Entrada', valor: (a) => <span className="numeros">{formatarData(a.entradaEm)}</span> },
        ...(dono ? [{ titulo: 'Custo', alinhar: 'direita' as const, valor: (a: Aparelho) => <span className="numeros">{dinheiro(a.custo)}</span> }] : []),
        { titulo: 'Preço de venda', alinhar: 'direita', valor: (a) => <span className="numeros">{dinheiro(a.precoVenda)}</span> },
      ]}
    />
  )
}
