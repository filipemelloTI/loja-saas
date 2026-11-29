import { Suspense } from 'react'
import Link from 'next/link'
import { Cartao } from '@/components/ui/Cartao'
import { Roda } from '@/components/ui/Botao'
import { Icone } from '@/components/Icone'
import { Contador } from '@/components/vitrine/Contador'
import { Palco3D } from '@/components/vitrine/Palco3D'
import { Prateleira } from '@/components/vitrine/Prateleira'
import type { Aviso } from '@/lib/avisos'
import { formatarReais } from '@/lib/dinheiro'
import { minhaComissaoCom, periodoDoMes } from '@/lib/financeiro'
import { contextoAtual } from '@/lib/sessao'
import { perfilEfetivo } from '@/lib/guarda'
import { criarClienteServidor } from '@/lib/supabase/servidor'
import { luzDaHora } from '@/lib/vitrine'
import { carregarInicio, type DadosInicio } from './_inicio/dados'

export default function Inicio() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-6">
          <h1 className="font-titulo text-3xl font-extrabold tracking-tight">Início</h1>
          <p role="status" className="flex items-center gap-2 text-tinta-suave">
            <Roda /> Acendendo a vitrine…
          </p>
        </div>
      }
    >
      <Conteudo />
    </Suspense>
  )
}

/** Dinheiro do topo sem centavos: é para ler de longe, o valor exato está no Financeiro. */
const reaisRedondo = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v)

const saudacao = (hora: number) => (hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite')
const horaSP = () => Number(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo', hour: 'numeric', hour12: false })) % 24

async function Conteudo() {
  const d = await carregarInicio()
  if (!d) return null // o layout já redireciona
  const hora = horaSP()
  const hoje = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-titulo text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">
            {d.primeiroNome ? `${saudacao(hora)}, ${d.primeiroNome}` : 'Início'}
          </h1>
          <p className="text-tinta-suave first-letter:uppercase">
            {hoje}
            {d.mes && <> · números de {d.rotuloMes.split(' ')[0].toLowerCase()} até hoje</>}
          </p>
        </div>
        <Numeros d={d} />
      </header>

      {d.estoqueLigado && <Vitrine d={d} luz={luzDaHora(hora)} />}

      <div className={`grid gap-4 ${d.estoqueLigado ? 'md:grid-cols-2' : ''}`}>
        {d.estoqueLigado && <Acabando d={d} />}
        <Cartao titulo="Precisa de você">
          <ListaAvisos avisos={d.avisos} />
        </Cartao>
      </div>

      <Suspense fallback={null}>
        <MinhaComissao />
      </Suspense>
    </div>
  )
}

/** Três números que valem uma olhada de longe: os do mês para o Dono, as contagens para a equipe. */
function Numeros({ d }: { d: DadosInicio }) {
  const itens: { valor: string; rotulo: string; contar?: boolean; tom?: string }[] = d.mes
    ? [
        { valor: reaisRedondo(d.mes.entrou), rotulo: 'entrou no mês', contar: true },
        {
          valor: reaisRedondo(d.mes.sobrou),
          rotulo: d.mes.percentual === null ? 'sobrou no mês' : `sobrou, ${d.mes.percentual.toLocaleString('pt-BR')}% do que entrou`,
          tom: d.mes.sobrou < 0 ? 'text-perigo' : '',
        },
        { valor: String(d.mes.quantidadeVendas), rotulo: `vendas e ${d.mes.quantidadeOS} OS entregues` },
      ]
    : [
        ...(d.contagens ? [{ valor: String(d.contagens.prontos), rotulo: 'prontos para entregar' }, { valor: String(d.contagens.naBancada), rotulo: 'aparelhos em serviço' }] : []),
        ...(d.estoqueLigado ? [{ valor: String(d.nichos.reduce((s, n) => s + n.unidades.length, 0)), rotulo: 'aparelhos à venda' }] : []),
      ]
  if (!itens.length) return null
  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-4 lg:flex-nowrap lg:gap-x-10">
      {itens.map((i) => (
        <div key={i.rotulo} className="flex flex-col-reverse justify-end gap-1">
          <dt className="text-sm text-tinta-suave">{i.rotulo}</dt>
          <dd className={`numeros text-3xl leading-none font-extrabold tracking-tight whitespace-nowrap sm:text-[2.6rem] ${i.tom ?? ''}`}>
            {i.contar ? <Contador texto={i.valor} /> : i.valor}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function Vitrine({ d, luz }: { d: DadosInicio; luz: string }) {
  const total = d.nichos.reduce((s, n) => s + n.unidades.length, 0)
  return (
    <section aria-label="Vitrine" className="vitrine grid lg:grid-cols-[300px_1fr]" data-luz={luz}>
      <div className="flex flex-col items-center gap-1 vitrine-divisa border-b px-5 pt-5 pb-5 lg:border-r lg:border-b-0">
        <h2 className="self-stretch text-sm font-semibold text-sobre-vitrine-suave">
          {d.destaque?.vendidos ? `Destaque de ${d.rotuloMes.split(' ')[0].toLowerCase()}` : 'Destaque da vitrine'}
        </h2>
        {d.destaque ? (
          <>
            <Palco3D
              modelo={`${d.destaque.marca} ${d.destaque.modelo}`}
              camera={d.destaque.camera}
              cores={d.destaque.cores}
              nomeLoja={d.nomeLoja}
            />
            <p className="text-xl font-extrabold tracking-tight">{d.destaque.modelo}</p>
            <p className="text-center text-sm text-balance text-sobre-vitrine-suave">
              {d.destaque.vendidos ? (
                <>
                  <strong className="text-sobre-vitrine">
                    {d.destaque.vendidos} {d.destaque.vendidos === 1 ? 'vendido' : 'vendidos'}
                  </strong>{' '}
                  no mês
                  {d.destaque.lucro !== null && <> · {formatarReais(d.destaque.lucro)} de lucro</>}
                </>
              ) : (
                'O modelo com mais unidades à venda'
              )}
            </p>
          </>
        ) : (
          <div className="palco">
            <div className="palco-cena grid place-items-center" aria-hidden>
              <span className="palco-pedestal" />
            </div>
            <p className="max-w-56 text-center text-sm text-sobre-vitrine-suave">
              Seu destaque aparece aqui quando o primeiro aparelho entrar no estoque.
            </p>
          </div>
        )}
      </div>

      <div className="min-w-0 px-4 pt-5 lg:px-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
          <h2 className="text-lg font-bold">Sua vitrine</h2>
          <p className="text-sm text-sobre-vitrine-suave">
            {total} {total === 1 ? 'aparelho à venda' : 'aparelhos à venda'}
          </p>
        </div>
        {d.nichos.length ? (
          <Prateleira nichos={d.nichos} />
        ) : (
          <p className="px-1 py-10 text-sobre-vitrine-suave">
            Nenhum aparelho à venda.{' '}
            <Link href="/estoque/entrada" className="font-semibold text-sobre-vitrine underline">
              Dar entrada no estoque
            </Link>
          </p>
        )}
      </div>
    </section>
  )
}

function Acabando({ d }: { d: DadosInicio }) {
  return (
    <Cartao titulo="Acabando no gancho">
      {d.acabando.length ? (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {d.acabando.slice(0, 6).map((i) => {
            const vagas = Math.min(Math.max(i.estoqueMinimo, i.quantidade, 1), 12)
            return (
              <li key={i.id}>
                <Link href={`/estoque/itens/${i.id}`} className="flex flex-col gap-1.5 rounded-lg hover:text-marca-forte">
                  <span className="cartela" aria-hidden>
                    {Array.from({ length: vagas }, (_, k) => (
                      <i key={k} className={k < i.quantidade ? 'tem' : ''} />
                    ))}
                  </span>
                  <span className="font-semibold leading-snug text-pretty">{i.nome}</span>
                  <span className="numeros text-sm text-tinta-suave">
                    {i.quantidade} em estoque · mínimo {i.estoqueMinimo}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-tinta-suave">Nada acabando. Itens que chegam ao estoque mínimo aparecem aqui.</p>
      )}
    </Cartao>
  )
}

const COR_TOM: Record<Aviso['tom'], string> = { info: 'bg-marca', aviso: 'bg-sinal', perigo: 'bg-perigo' }

/** Avisos do dia (spec §13), só do que este perfil vê nos módulos da loja. */
function ListaAvisos({ avisos }: { avisos: Aviso[] }) {
  if (!avisos.length) {
    return (
      <p className="flex items-start gap-3 text-pretty text-tinta-suave">
        <Icone nome="inicio" className="mt-0.5 size-5 shrink-0" />
        Nada pendente agora. Aparelhos prontos, orçamentos sem resposta, garantias vencendo e estoque acabando aparecem aqui.
      </p>
    )
  }
  return (
    <ul aria-label="Avisos de hoje" className="flex flex-col divide-y divide-linha">
      {avisos.map((a) => (
        <li key={a.chave}>
          <Link href={a.href} className="flex min-h-12 items-center gap-3 py-2 text-tinta hover:text-marca-forte">
            <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${COR_TOM[a.tom]}`} />
            <span className="min-w-0 flex-1 text-pretty">{a.texto}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** Comissão do próprio técnico no mês, quando o Dono liga a opção (spec §12). */
async function MinhaComissao() {
  const ctx = await contextoAtual()
  const perfil = ctx ? perfilEfetivo(ctx) : null
  if (!ctx?.loja || perfil !== 'tecnico') return null
  const periodo = periodoDoMes(undefined)
  const c = await minhaComissaoCom(await criarClienteServidor(), periodo)
  if (!c) return null
  return (
    <Cartao etiqueta={periodo.rotulo} titulo="Sua comissão">
      <dl className="grid grid-cols-3 gap-4">
        {(
          [
            ['Ganhou no mês', c.ganhou],
            ['Recebeu no mês', c.pago],
            ['A receber', c.saldo],
          ] as const
        ).map(([rotulo, valor]) => (
          <div key={rotulo} className="flex flex-col gap-0.5">
            <dt className="sobrancelha">{rotulo}</dt>
            <dd className="numeros text-xl font-semibold text-tinta">{formatarReais(valor)}</dd>
          </div>
        ))}
      </dl>
      {c.os.length > 0 && (
        <p className="mt-3 text-sm text-tinta-suave">
          OS do mês: {c.os.map((o) => `nº ${o.numero} (${formatarReais(o.comissao)})`).join(', ')}
        </p>
      )}
    </Cartao>
  )
}
