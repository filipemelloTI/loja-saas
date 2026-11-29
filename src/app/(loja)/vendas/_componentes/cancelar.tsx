'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { Retorno } from '@/components/ui/Avisos'
import { Botao } from '@/components/ui/Botao'
import { Campo } from '@/components/ui/Campo'
import { cancelarVenda } from '../acoes'

/** Cancelamento da venda pelo Dono: pede o motivo e uma confirmação antes. */
export function CancelarVenda({ vendaId, temTroca }: { vendaId: string; temTroca: boolean }) {
  const [motivo, setMotivo] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)
  const [pendente, iniciar] = useTransition()

  function enviar(e: FormEvent) {
    e.preventDefault()
    if (!confirmar) return setConfirmar(true)
    setMsg(null)
    iniciar(async () => {
      try {
        const r = await cancelarVenda(vendaId, motivo)
        if (!r.ok) return setMsg({ ok: false, texto: r.erro })
        setMsg({ ok: true, texto: 'Venda cancelada. Os itens voltaram para o estoque.' })
        setConfirmar(false)
      } catch {
        setMsg({ ok: false, texto: 'Não foi possível cancelar agora. Confira sua conexão e tente de novo.' })
      }
    })
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-3">
      <Campo name="motivoCancelamento" rotulo="Motivo do cancelamento" required maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      {confirmar && (
        <p role="alert" className="text-sobre-sinal-suave">
          Os itens voltam para o estoque{temTroca ? ' e o aparelho da troca sai dele' : ''}. Devolva o dinheiro ao cliente por fora. Isso não
          pode ser desfeito.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Botao type="submit" variante={confirmar ? 'perigo' : 'secundario'} carregando={pendente} rotuloCarregando="Cancelando…">
          {confirmar ? 'Confirmar cancelamento' : 'Cancelar venda'}
        </Botao>
        {confirmar && (
          <Botao variante="discreto" onClick={() => setConfirmar(false)}>
            Voltar
          </Botao>
        )}
      </div>
      <Retorno msg={msg} />
    </form>
  )
}
