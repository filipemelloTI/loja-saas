'use client'

import { useId, useState, useTransition, type FormEvent } from 'react'
import { Retorno } from '@/components/ui/Avisos'
import { Botao } from '@/components/ui/Botao'
import { Campo, Rotulo } from '@/components/ui/Campo'
import { formatarReais, lerReais } from '@/lib/dinheiro'
import type { Resultado } from '@/lib/resultado'
import { pagarComissao, removerDespesa, salvarDespesa } from '../acoes'

const CAIXA = 'min-h-11 w-full rounded-lg border border-linha-forte bg-superficie px-3 text-base text-tinta'
const hojeSP = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())

function useAcao() {
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)
  const [pendente, iniciar] = useTransition()
  function executar(chamada: () => Promise<Resultado>, sucesso: string, aoTerminar?: () => void) {
    setMsg(null)
    iniciar(async () => {
      try {
        const r = await chamada()
        if (!r.ok) return setMsg({ ok: false, texto: r.erro })
        setMsg({ ok: true, texto: sucesso })
        aoTerminar?.()
      } catch {
        setMsg({ ok: false, texto: 'Não foi possível salvar agora. Confira sua conexão e tente de novo.' })
      }
    })
  }
  return { msg, setMsg, pendente, executar }
}

/** Lançar despesa (aluguel, luz, internet…) para o "sobrou" do mês ser real. */
export function NovaDespesa({ dataPadrao }: { dataPadrao: string }) {
  const base = useId()
  const [data, setData] = useState(dataPadrao)
  const [descricao, setDescricao] = useState('')
  const [categoria, setCategoria] = useState<'fixa' | 'variavel'>('fixa')
  const [valor, setValor] = useState('')
  const { msg, setMsg, pendente, executar } = useAcao()

  function enviar(e: FormEvent) {
    e.preventDefault()
    const v = lerReais(valor)
    if (Number.isNaN(v)) return setMsg({ ok: false, texto: 'Valor inválido. Exemplo: 1.500,00.' })
    executar(() => salvarDespesa({ data, descricao, categoria, valor: v }), 'Despesa lançada.', () => {
      setDescricao('')
      setValor('')
    })
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr_10rem_9rem_auto] sm:items-end">
        <Campo name="data" id={`${base}-data`} rotulo="Data" type="date" required value={data} onChange={(e) => setData(e.target.value)} />
        <Campo name="descricao" id={`${base}-desc`} rotulo="Descrição" required maxLength={120} placeholder="Ex.: Aluguel" value={descricao} onChange={(e) => setDescricao(e.target.value)} />
        <div className="flex flex-col gap-1.5">
          <Rotulo htmlFor={`${base}-cat`}>Tipo</Rotulo>
          <select id={`${base}-cat`} value={categoria} onChange={(e) => setCategoria(e.target.value as 'fixa' | 'variavel')} className={CAIXA}>
            <option value="fixa">Fixa</option>
            <option value="variavel">Variável</option>
          </select>
        </div>
        <Campo name="valor" id={`${base}-valor`} rotulo="Valor (R$)" required inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} />
        <Botao type="submit" carregando={pendente} rotuloCarregando="Lançando…">
          Lançar
        </Botao>
      </div>
      <Retorno msg={msg} />
    </form>
  )
}

export function RemoverDespesa({ id, descricao }: { id: string; descricao: string }) {
  const { msg, pendente, executar } = useAcao()
  return (
    <div className="flex flex-col items-end gap-1">
      <Botao variante="discreto" carregando={pendente} rotuloCarregando="…" aria-label={`Remover ${descricao}`} onClick={() => executar(() => removerDespesa(id), 'Removida.')}>
        Remover
      </Botao>
      <Retorno msg={msg} />
    </div>
  )
}

/** Registrar pagamento de comissão a um técnico (não passa do saldo). */
export function PagarComissao({ membroId, nome, saldo }: { membroId: string; nome: string; saldo: number }) {
  const base = useId()
  const [valor, setValor] = useState(saldo > 0 ? saldo.toFixed(2).replace('.', ',') : '')
  const [data, setData] = useState(hojeSP)
  const [observacao, setObservacao] = useState('')
  const { msg, setMsg, pendente, executar } = useAcao()

  if (saldo <= 0) return <p className="text-sm text-tinta-suave">Nada a pagar.</p>

  function enviar(e: FormEvent) {
    e.preventDefault()
    const v = lerReais(valor)
    if (Number.isNaN(v)) return setMsg({ ok: false, texto: 'Valor inválido.' })
    executar(() => pagarComissao({ membroId, valor: v, data, observacao }), `Pagamento a ${nome} registrado.`)
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-2">
      <div className="grid gap-2 sm:grid-cols-[9rem_10rem_1fr_auto] sm:items-end">
        <Campo name={`valor-${membroId}`} id={`${base}-v`} rotulo="Valor (R$)" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} dica={`Saldo ${formatarReais(saldo)}`} />
        <Campo name={`data-${membroId}`} id={`${base}-d`} rotulo="Data" type="date" value={data} onChange={(e) => setData(e.target.value)} />
        <Campo name={`obs-${membroId}`} id={`${base}-o`} rotulo="Observação" opcional placeholder="Ex.: Pix" value={observacao} onChange={(e) => setObservacao(e.target.value)} />
        <Botao type="submit" variante="secundario" carregando={pendente} rotuloCarregando="Registrando…">
          Registrar pagamento
        </Botao>
      </div>
      <Retorno msg={msg} />
    </form>
  )
}
