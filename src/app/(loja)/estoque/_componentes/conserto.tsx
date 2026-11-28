'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent } from 'react'
import { Retorno } from '@/components/ui/Avisos'
import { Botao } from '@/components/ui/Botao'
import { Campo } from '@/components/ui/Campo'
import { abrirOSAparelho } from '../acoes'

/** Abre a OS interna de conserto do aparelho e leva direto para ela. */
export function AbrirConserto({ aparelhoId }: { aparelhoId: string }) {
  const router = useRouter()
  const [defeito, setDefeito] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)
  const [pendente, iniciar] = useTransition()

  function enviar(e: FormEvent) {
    e.preventDefault()
    setMsg(null)
    iniciar(async () => {
      try {
        const r = await abrirOSAparelho(aparelhoId, defeito)
        if (!r.ok) return setMsg({ ok: false, texto: r.erro })
        if (r.id) router.push(`/servico/${r.id}`)
      } catch {
        setMsg({ ok: false, texto: 'Não foi possível abrir agora. Confira sua conexão e tente de novo.' })
      }
    })
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-3">
      <Campo
        name="defeitoConserto"
        rotulo="O que precisa ser feito"
        required
        maxLength={500}
        placeholder="Ex.: trocar a bateria antes de pôr à venda"
        value={defeito}
        onChange={(e) => setDefeito(e.target.value)}
        dica="Abre uma OS interna. As peças usadas nela somam ao custo do aparelho na entrega."
      />
      <div>
        <Botao type="submit" variante="secundario" carregando={pendente} rotuloCarregando="Abrindo…">
          Abrir OS de conserto
        </Botao>
      </div>
      <Retorno msg={msg} />
    </form>
  )
}
