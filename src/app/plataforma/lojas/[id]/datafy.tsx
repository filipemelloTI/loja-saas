'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { Retorno } from '@/components/ui/Avisos'
import { Botao } from '@/components/ui/Botao'
import { Campo } from '@/components/ui/Campo'
import { salvarNumeroDatafy } from '../../acoes'

/** Liga a loja ao número da Datafy: as listas que chegam nesse número entram no módulo Fornecedores dela. */
export function NumeroDatafy({ lojaId, atual }: { lojaId: string; atual: string | null }) {
  const [valor, setValor] = useState(atual ?? '')
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)
  const [pendente, iniciar] = useTransition()

  function enviar(e: FormEvent) {
    e.preventDefault()
    setMsg(null)
    iniciar(async () => {
      try {
        const r = await salvarNumeroDatafy(lojaId, valor)
        setMsg(r.ok ? { ok: true, texto: valor.trim() ? 'Número salvo.' : 'Recebimento desligado.' } : { ok: false, texto: r.erro })
      } catch {
        setMsg({ ok: false, texto: 'Não foi possível salvar agora. Tente de novo.' })
      }
    })
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-3">
      <Campo
        name="datafyPhoneNumberId"
        rotulo="Phone number ID da Datafy"
        opcional
        value={valor}
        onChange={(e) => setValor(e.target.value)}
        dica="Só mensagens de fornecedores cadastrados e ativos desta loja são lidas; o resto é descartado sem gravar. Vazio desliga."
      />
      <div>
        <Botao type="submit" variante="secundario" carregando={pendente} rotuloCarregando="Salvando…">
          Salvar número
        </Botao>
      </div>
      <Retorno msg={msg} />
    </form>
  )
}
