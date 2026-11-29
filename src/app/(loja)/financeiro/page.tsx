import type { Metadata } from 'next'
import Link from 'next/link'
import { Cartao } from '@/components/ui/Cartao'
import { TabelaResponsiva } from '@/components/ui/TabelaResponsiva'
import { formatarReais } from '@/lib/dinheiro'
import { formatarData } from '@/lib/formatar'
import { formaCamera } from '@/lib/vitrine'
import { Aparelho } from '@/components/vitrine/Aparelho'
import { CascaFinanceiro, NavegarMes } from './_componentes/casca'
import { carregarPainel } from './dados'

export const metadata: Metadata = { title: 'Financeiro' }

type Props = { searchParams: Promise<{ mes?: string | string[] }> }

export default function PaginaFinanceiro({ searchParams }: Props) {
  return (
    <CascaFinanceiro atual="/financeiro" titulo="Financeiro" sobre="Quanto entrou, quanto custou e quanto sobrou no mês. OS conta na entrega; venda, na data da venda.">
      <Conteudo searchParams={searchParams} />
    </CascaFinanceiro>
  )
}

function Linha({ rotulo, valor, menos = false, forte = false }: { rotulo: string; valor: number; menos?: boolean; forte?: boolean }) {
  return (
    <div className={`contents ${forte ? 'font-semibold text-tinta' : 'text-tinta-suave'}`}>
      <dt>{rotulo}</dt>
      <dd className="numeros text-right">
        {menos && valor > 0 ? '− ' : ''}
        {formatarReais(valor)}
      </dd>
    </div>
  )
}

/**
 * Entrou − custou = sobrou, em números grandes e numa barra só: a parte verde é o que ficou.
 * A região se chama "Quanto sobrou" (o e2e e o leitor de tela procuram por ela).
 */
function Balanca({ entrou, sobrou, percentual }: { entrou: number; sobrou: number; percentual: number | null }) {
  const custou = Math.round((entrou - sobrou) * 100) / 100
  const fatia = entrou > 0 ? Math.min(Math.max(sobrou / entrou, 0), 1) : 0
  const partes = [
    { rotulo: 'Entrou', valor: formatarReais(entrou), classe: 'text-tinta' },
    { rotulo: 'Custou', valor: `− ${formatarReais(custou)}`, classe: 'text-tinta-suave' },
  ]
  return (
    <section aria-label="Quanto sobrou" className="realce flex flex-col gap-5 rounded-2xl border border-linha bg-superficie p-5 sm:p-7">
      <div className="flex flex-wrap items-end gap-x-10 gap-y-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-sm font-semibold text-tinta-suave">Quanto sobrou</h2>
          <p className={`numeros text-5xl leading-none font-extrabold tracking-tight sm:text-6xl ${sobrou < 0 ? 'text-perigo' : 'text-tinta'}`}>
            {formatarReais(sobrou)}
          </p>
          <p className="text-tinta-suave">{percentual === null ? 'Nada entrou neste mês.' : `${percentual.toLocaleString('pt-BR')}% do que entrou`}</p>
        </div>
        <dl className="flex gap-8 pb-1">
          {partes.map((p) => (
            <div key={p.rotulo} className="flex flex-col-reverse justify-end gap-1">
              <dt className="text-sm text-tinta-suave">{p.rotulo}</dt>
              <dd className={`numeros text-2xl font-bold ${p.classe}`}>{p.valor}</dd>
            </div>
          ))}
        </dl>
      </div>
      {entrou > 0 && (
        <div aria-hidden className="flex h-3 overflow-hidden rounded-full bg-superficie-2">
          <span className="h-full bg-linha-forte/50" style={{ width: `${(1 - fatia) * 100}%` }} />
          <span className="h-full bg-marca" style={{ width: `${fatia * 100}%` }} />
        </div>
      )}
    </section>
  )
}

async function Conteudo({ searchParams }: Props) {
  const { mes } = await searchParams
  const { periodo, resumo, os, servicos, vendas, modelos } = await carregarPainel(Array.isArray(mes) ? mes[0] : mes)
  if (!resumo) return <p className="text-tinta-suave">Não foi possível montar o resumo agora. Tente de novo.</p>

  return (
    <>
      <NavegarMes base="/financeiro" rotulo={periodo.rotulo} anterior={periodo.anterior} proximo={periodo.proximo} />

      <Balanca entrou={resumo.entrou} sobrou={resumo.sobrou} percentual={resumo.percentual} />

      <div className="grid gap-4 md:grid-cols-2">
        <Cartao etiqueta="Receita" titulo="Entrou">
          <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1">
            <Linha rotulo={`Serviços entregues (${resumo.quantidadeOS})`} valor={resumo.receitaOS} />
            <Linha rotulo="Devoluções (avaliação/sinal)" valor={resumo.receitaDevolucoes} />
            <Linha rotulo={`Vendas (${resumo.quantidadeVendas})`} valor={resumo.receitaVendas} />
            <Linha rotulo="Total" valor={resumo.entrou} forte />
          </dl>
        </Cartao>
        <Cartao etiqueta="Saídas do mês" titulo="Custou">
          <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1">
            <Linha rotulo="Peças usadas nas OS" valor={resumo.custoPecas} menos />
            <Linha rotulo="Itens vendidos" valor={resumo.custoItens} menos />
            <Linha rotulo="Comissões" valor={resumo.comissoes} menos />
            <Linha rotulo="Despesas" valor={resumo.despesas} menos />
          </dl>
          <p className="mt-3 border-t border-linha pt-3 text-sm text-tinta-suave">
            Compras de estoque no mês: <span className="numeros font-semibold text-tinta">{formatarReais(resumo.compras)}</span> (saiu do caixa, mas só
            vira custo quando o item é vendido ou usado).
          </p>
        </Cartao>
      </div>

      <div className="flex flex-wrap gap-4 text-sm">
        <Link href={`/financeiro/despesas?mes=${periodo.mes}`} className="font-semibold text-marca underline">
          Lançar despesas
        </Link>
        <Link href={`/financeiro/comissoes?mes=${periodo.mes}`} className="font-semibold text-marca underline">
          Comissões dos técnicos
        </Link>
      </div>

      <Cartao etiqueta="Por OS entregue" titulo="Lucro dos serviços">
        <TabelaResponsiva
          legenda="Lucro por OS"
          linhas={os}
          chave={(o) => o.id}
          vazio="Nenhuma OS entregue neste mês."
          colunas={[
            {
              titulo: 'OS',
              valor: (o) => (
                <Link href={`/servico/${o.id}`} className="numeros text-marca-forte hover:underline">
                  Nº {o.numero}
                </Link>
              ),
            },
            {
              titulo: 'Aparelho',
              valor: (o) => (
                <span className="flex flex-col">
                  {o.aparelho}
                  {o.garantias.length > 0 && (
                    <span className="text-sm text-tinta-suave">Inclui o custo da garantia (OS nº {o.garantias.join(', ')})</span>
                  )}
                  {o.garantiaDe && <span className="text-sm text-tinta-suave">Garantia da OS nº {o.garantiaDe.numero}</span>}
                </span>
              ),
            },
            { titulo: 'Entrega', valor: (o) => <span className="numeros">{formatarData(o.data)}</span> },
            { titulo: 'Total', alinhar: 'direita', valor: (o) => <span className="numeros">{formatarReais(o.total)}</span> },
            { titulo: 'Peças', alinhar: 'direita', valor: (o) => <span className="numeros">{formatarReais(o.custo)}</span> },
            { titulo: 'Comissão', alinhar: 'direita', valor: (o) => <span className="numeros">{formatarReais(o.comissao)}</span> },
            { titulo: 'Lucro', alinhar: 'direita', valor: (o) => <span className={`numeros font-semibold ${o.lucro < 0 ? 'text-perigo' : ''}`}>{formatarReais(o.lucro)}</span> },
          ]}
        />
      </Cartao>

      <Cartao etiqueta="Serviços do catálogo" titulo="Lucro por serviço">
        <p className="mb-3 text-sm text-tinta-suave">
          O lucro de cada OS é dividido entre os serviços do orçamento aprovado, na proporção do preço de cada um.
        </p>
        <TabelaResponsiva
          legenda="Lucro por serviço do catálogo"
          linhas={servicos}
          chave={(s) => s.servico}
          vazio="Nenhum serviço entregue neste mês."
          colunas={[
            { titulo: 'Serviço', valor: (s) => s.servico },
            { titulo: 'Vezes', alinhar: 'direita', valor: (s) => <span className="numeros">{s.vezes}</span> },
            { titulo: 'Cobrado', alinhar: 'direita', valor: (s) => <span className="numeros">{formatarReais(s.receita)}</span> },
            {
              titulo: 'Lucro',
              alinhar: 'direita',
              valor: (s) => <span className={`numeros font-semibold ${s.lucro < 0 ? 'text-perigo' : ''}`}>{formatarReais(s.lucro)}</span>,
            },
          ]}
        />
      </Cartao>

      <Cartao etiqueta="Por venda" titulo="Lucro das vendas">
        <TabelaResponsiva
          legenda="Lucro por venda"
          linhas={vendas}
          chave={(v) => v.id}
          vazio="Nenhuma venda neste mês."
          colunas={[
            {
              titulo: 'Venda',
              valor: (v) => (
                <Link href={`/vendas/${v.id}`} className="numeros text-marca-forte hover:underline">
                  Nº {v.numero}
                </Link>
              ),
            },
            { titulo: 'Data', valor: (v) => <span className="numeros">{formatarData(v.data)}</span> },
            { titulo: 'Total', alinhar: 'direita', valor: (v) => <span className="numeros">{formatarReais(v.total)}</span> },
            { titulo: 'Custo', alinhar: 'direita', valor: (v) => <span className="numeros">{formatarReais(v.custo)}</span> },
            { titulo: 'Lucro', alinhar: 'direita', valor: (v) => <span className="numeros font-semibold">{formatarReais(v.lucro)}</span> },
          ]}
        />
      </Cartao>

      <Cartao etiqueta="Aparelhos vendidos" titulo="Lucro por modelo">
        <TabelaResponsiva
          legenda="Lucro por modelo de aparelho vendido"
          linhas={modelos}
          chave={(m) => m.modelo}
          vazio="Nenhum aparelho vendido neste mês."
          colunas={[
            {
              titulo: 'Modelo',
              valor: (m) => (
                <span className="flex items-center gap-3">
                  <Aparelho hex={null} camera={formaCamera(m.modelo)} tamanho="mini" />
                  {m.modelo}
                </span>
              ),
            },
            { titulo: 'Vendidos', alinhar: 'direita', valor: (m) => <span className="numeros">{m.quantidade}</span> },
            { titulo: 'Receita', alinhar: 'direita', valor: (m) => <span className="numeros">{formatarReais(m.receita)}</span> },
            { titulo: 'Custo', alinhar: 'direita', valor: (m) => <span className="numeros">{formatarReais(m.custo)}</span> },
            { titulo: 'Lucro', alinhar: 'direita', valor: (m) => <span className="numeros font-semibold">{formatarReais(m.lucro)}</span> },
          ]}
        />
      </Cartao>
    </>
  )
}
