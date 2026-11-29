import type { Metadata } from 'next'
import Link from 'next/link'
import { classesBotao } from '@/components/ui/Botao'
import { Cartao } from '@/components/ui/Cartao'
import { Selo } from '@/components/ui/Selo'
import { formatarReais } from '@/lib/dinheiro'
import { formatarData } from '@/lib/formatar'
import { linkCompra } from '@/lib/listas/comprar'
import type { GrupoMatriz } from '@/lib/listas/matriz'
import { CascaFornecedores } from './_componentes/casca'
import { CAIXA } from './_componentes/comum'
import { carregarMatriz } from './dados'

export const metadata: Metadata = { title: 'Fornecedores' }

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ''

export default function PaginaFornecedores({ searchParams }: Props) {
  return (
    <CascaFornecedores
      atual="/fornecedores"
      titulo="Fornecedores"
      sobre="Quem tem o melhor preço de cada produto, pela lista mais recente de cada fornecedor."
    >
      <Conteudo searchParams={searchParams} />
    </CascaFornecedores>
  )
}

async function Conteudo({ searchParams }: Props) {
  const busca = await searchParams
  const q = um(busca.q).trim().slice(0, 80)
  const fornecedor = um(busca.fornecedor)
  const condicao = um(busca.condicao)
  const categoria = um(busca.categoria) === 'todos' ? 'todos' : um(busca.categoria) === 'outro' ? 'outro' : 'iphone'
  const { grupos, fornecedores, semDePara, podeComprar } = await carregarMatriz()

  const termo = q.toLowerCase()
  const filtrados: GrupoMatriz[] = grupos
    .filter((g) => categoria === 'todos' || g.categoria === categoria)
    .filter((g) => !termo || g.produto.toLowerCase().includes(termo))
    .map((g) => ({
      ...g,
      linhas: g.linhas.filter((l) => (!fornecedor || l.fornecedor === fornecedor) && (!condicao || l.condicao === condicao)),
    }))
    .filter((g) => g.linhas.length > 0)

  return (
    <>
      {semDePara > 0 && (
        <p className="rounded-lg border border-sinal bg-sinal-suave px-4 py-3 text-sm text-sobre-sinal-suave">
          {semDePara} {semDePara === 1 ? 'modelo ainda não tem' : 'modelos ainda não têm'} nome padronizado. Padronize em{' '}
          <Link href="/fornecedores/depara" className="font-semibold underline">
            DePara
          </Link>{' '}
          para juntar o mesmo produto de fornecedores diferentes.
        </p>
      )}

      <form action="/fornecedores" role="search" className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr_1fr_auto] sm:items-end">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="mz-q" className="text-sm font-semibold text-tinta">
            Produto
          </label>
          <input id="mz-q" name="q" type="search" defaultValue={q} placeholder="Ex.: 15 Pro Max" className={CAIXA} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="mz-forn" className="text-sm font-semibold text-tinta">
            Fornecedor
          </label>
          <select id="mz-forn" name="fornecedor" defaultValue={fornecedor} className={CAIXA}>
            <option value="">Todos</option>
            {fornecedores.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="mz-cond" className="text-sm font-semibold text-tinta">
            Condição
          </label>
          <select id="mz-cond" name="condicao" defaultValue={condicao} className={CAIXA}>
            <option value="">Todas</option>
            <option>Lacrado</option>
            <option>Seminovo</option>
            <option>CPO</option>
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="mz-cat" className="text-sm font-semibold text-tinta">
            Produtos
          </label>
          <select id="mz-cat" name="categoria" defaultValue={categoria} className={CAIXA}>
            <option value="iphone">Só iPhone</option>
            <option value="outro">Outros Apple</option>
            <option value="todos">Todos</option>
          </select>
        </div>
        <button type="submit" className={classesBotao('secundario')}>
          Filtrar
        </button>
      </form>

      {grupos.length === 0 ? (
        <p className="rounded-lg border border-dashed border-linha-forte p-6 text-tinta-suave">
          Nenhuma lista ainda. Cadastre os fornecedores e toque em{' '}
          <Link href="/fornecedores/nova-lista" className="font-semibold text-marca underline">
            Colar lista
          </Link>
          .
        </p>
      ) : filtrados.length === 0 ? (
        <p className="text-tinta-suave">Nada com esses filtros.</p>
      ) : (
        <div className="flex flex-col gap-4">
          {filtrados.map((g) => (
            <Cartao key={g.produto} titulo={g.produto} etiqueta={`${g.linhas.length} ${g.linhas.length === 1 ? 'oferta' : 'ofertas'}`}>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[40rem] border-collapse text-sm">
                  <caption className="sr-only">Ranking de preços de {g.produto}</caption>
                  <thead>
                    <tr className="border-b border-linha text-left">
                      {['#', 'Fornecedor', 'Cor', 'Condição', 'Região', 'Preço', 'Dif. 1º', 'Dif. %', 'Lista', 'Variação', ''].map((t) => (
                        <th key={t} className={`sobrancelha px-2 py-2 ${['Preço', 'Dif. 1º', 'Dif. %', 'Variação'].includes(t) ? 'text-right' : ''}`}>
                          {t}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {g.linhas.map((l) => (
                      <tr key={`${l.fornecedor}|${l.cor}|${l.condicao}|${l.regiao}|${l.preco}`} className="border-b border-linha last:border-0">
                        <td className="numeros px-2 py-2 text-tinta-suave">{l.posicao}</td>
                        <td className="px-2 py-2 font-semibold text-tinta">{l.fornecedor}</td>
                        <td className="px-2 py-2">{l.cor || '—'}</td>
                        <td className="px-2 py-2">
                          {l.condicao}
                          {l.bateria !== null && <span className="numeros text-tinta-suave"> · {l.bateria}%</span>}
                        </td>
                        <td className="px-2 py-2">{l.regiao || '—'}</td>
                        <td className="numeros px-2 py-2 text-right font-semibold">{formatarReais(l.preco)}</td>
                        <td className="numeros px-2 py-2 text-right text-tinta-suave">{l.dif1 === null ? '—' : `+${formatarReais(l.dif1)}`}</td>
                        <td className="numeros px-2 py-2 text-right text-tinta-suave">
                          {l.difPct === null ? '—' : `+${l.difPct.toLocaleString('pt-BR')}%`}
                        </td>
                        <td className="numeros px-2 py-2 text-tinta-suave">{formatarData(l.recebidaEm)}</td>
                        <td className="numeros px-2 py-2 text-right">
                          {l.variacao === null || l.variacao === 0 ? (
                            <span className="text-tinta-suave">—</span>
                          ) : (
                            <span className={l.variacao < 0 ? 'text-marca-forte' : 'text-perigo'}>
                              {l.variacao > 0 ? '+' : '−'}
                              {formatarReais(Math.abs(l.variacao))}
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2">
                          <span className="inline-flex flex-wrap items-center gap-2">
                            {l.situacao && <Selo tom={l.situacao === 'Melhor' ? 'info' : 'aviso'}>{l.situacao}</Selo>}
                            {podeComprar && (
                              <Link
                                href={linkCompra({
                                  fornecedorId: l.fornecedorId,
                                  produto: g.produto,
                                  cor: l.cor,
                                  preco: l.preco,
                                  condicao: l.condicao,
                                  categoria: g.categoria,
                                })}
                                className="whitespace-nowrap text-sm font-semibold text-marca hover:underline"
                                aria-label={`Comprar ${g.produto} ${l.cor} de ${l.fornecedor}`}
                              >
                                Comprar
                              </Link>
                            )}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Cartao>
          ))}
        </div>
      )}
    </>
  )
}
