import { Suspense } from 'react'
import Link from 'next/link'
import { Cartao, Sobrancelha } from '@/components/ui/Cartao'
import { Icone, type NomeIcone } from '@/components/Icone'
import { contextoAtual } from '@/lib/sessao'
import { perfilEfetivo } from '@/lib/guarda'
import { itensMenu } from '@/lib/menu'
import { Roda } from '@/components/ui/Botao'
import { carregarAvisosCom, type Aviso } from '@/lib/avisos'
import { formatarReais } from '@/lib/dinheiro'
import { minhaComissaoCom, periodoDoMes } from '@/lib/financeiro'
import { criarClienteServidor } from '@/lib/supabase/servidor'

export default function Inicio() {
  return (
    <div className="flex flex-col gap-6">
      <Suspense
        fallback={<h1 className="font-titulo text-3xl font-bold tracking-tight">Início</h1>}
      >
        <Saudacao />
      </Suspense>

      <Cartao etiqueta="Hoje" titulo="Avisos">
        <Suspense
          fallback={
            <p role="status" className="flex items-center gap-2 text-tinta-suave">
              <Roda /> Conferindo…
            </p>
          }
        >
          <ListaAvisos />
        </Suspense>
      </Cartao>

      <Suspense fallback={null}>
        <MinhaComissao />
      </Suspense>

      <Suspense fallback={null}>
        <Atalhos />
      </Suspense>
    </div>
  )
}

const COR_TOM: Record<Aviso['tom'], string> = {
  info: 'bg-marca',
  aviso: 'bg-sinal',
  perigo: 'bg-perigo',
}

/** Avisos do dia (spec §13), só do que este perfil vê nos módulos da loja. */
async function ListaAvisos() {
  const ctx = await contextoAtual()
  const perfil = ctx ? perfilEfetivo(ctx) : null
  if (!ctx?.loja || !perfil) return null
  const avisos = await carregarAvisosCom(await criarClienteServidor(), perfil, ctx.loja.modulos)

  if (!avisos.length) {
    return (
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-superficie-2 text-tinta-suave">
          <Icone nome="inicio" className="size-5" />
        </span>
        <p className="max-w-prose text-pretty text-tinta-suave">
          Nada pendente agora. Aparelhos prontos, orçamentos sem resposta, garantias vencendo e estoque acabando aparecem aqui.
        </p>
      </div>
    )
  }

  return (
    <ul aria-label="Avisos de hoje" className="flex flex-col divide-y divide-linha">
      {avisos.map((a) => (
        <li key={a.chave}>
          <Link href={a.href} className="group flex min-h-12 items-center gap-3 py-2 text-tinta hover:text-marca-forte">
            <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${COR_TOM[a.tom]}`} />
            <span className="min-w-0 flex-1 text-pretty">{a.texto}</span>
            <span aria-hidden className="text-tinta-suave transition-transform group-hover:translate-x-0.5">
              →
            </span>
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

async function Saudacao() {
  const ctx = await contextoAtual()
  const primeiroNome = ctx?.membro?.nome.split(' ')[0]
  const hoje = new Date().toLocaleDateString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'long',
    day: '2-digit',
    month: 'long',
  })

  return (
    <div className="flex flex-col gap-1.5">
      <Sobrancelha>{hoje}</Sobrancelha>
      <h1 className="font-titulo text-3xl font-bold tracking-tight text-balance">
        {primeiroNome ? `Olá, ${primeiroNome}` : 'Início'}
      </h1>
    </div>
  )
}

async function Atalhos() {
  const ctx = await contextoAtual()
  const perfil = ctx ? perfilEfetivo(ctx) : null
  if (!ctx?.loja || !perfil) return null // o layout já redireciona
  const atalhos = itensMenu(perfil, ctx.loja.modulos).filter((i) => i.href !== '/')

  return (
    <nav aria-label="Atalhos" className="flex flex-col gap-3">
      <Sobrancelha>Ir para</Sobrancelha>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {atalhos.map((a) => (
          <li key={a.href}>
            <Link
              href={a.href}
              className={
                'realce group flex min-h-24 flex-col justify-between gap-3 rounded-xl border ' +
                'border-linha bg-superficie p-4 transition-colors hover:border-marca hover:bg-marca-suave'
              }
            >
              <span className="grid size-10 place-items-center rounded-lg bg-marca-suave text-marca transition-colors group-hover:bg-marca group-hover:text-sobre-marca">
                <Icone nome={a.area as NomeIcone} className="size-5" />
              </span>
              <span className="font-titulo font-semibold text-tinta">{a.rotulo}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
