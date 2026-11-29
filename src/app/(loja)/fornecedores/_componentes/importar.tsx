'use client'

import { useId, useState, useTransition, type FormEvent } from 'react'
import { Retorno } from '@/components/ui/Avisos'
import { Botao } from '@/components/ui/Botao'
import { Rotulo } from '@/components/ui/Campo'
import { importarPlanilha } from '../acoes'
import { CAIXA_TEXTO } from './comum'

/** Cola das abas Fornecedores e DePara da planilha antiga. */
export function ImportarPlanilha() {
  const base = useId()
  const [fornecedores, setFornecedores] = useState('')
  const [depara, setDepara] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)
  const [pendente, iniciar] = useTransition()

  function enviar(e: FormEvent) {
    e.preventDefault()
    setMsg(null)
    iniciar(async () => {
      try {
        const r = await importarPlanilha(fornecedores, depara)
        if (!r.ok) return setMsg({ ok: false, texto: r.erro })
        const partes = [
          `${r.fornecedoresNovos ?? 0} fornecedores novos`,
          `${r.fornecedoresAtualizados ?? 0} atualizados`,
          `${r.regras ?? 0} regras de DePara`,
        ]
        const avisos = [
          r.ignoradas ? `${r.ignoradas} linhas de fornecedor sem nome ou telefone válido ficaram de fora` : '',
          r.pendentes ? `${r.pendentes} regras "Pendente" não entraram (confirme no DePara depois)` : '',
        ].filter(Boolean)
        setMsg({ ok: true, texto: `Importado: ${partes.join(', ')}.${avisos.length ? ' ' + avisos.join('; ') + '.' : ''}` })
        setFornecedores('')
        setDepara('')
      } catch {
        setMsg({ ok: false, texto: 'Não foi possível importar agora. Confira sua conexão e tente de novo.' })
      }
    })
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-5">
      <ol className="list-decimal space-y-1 pl-5 text-sm text-tinta-suave">
        <li>Abra a planilha antiga e vá na aba.</li>
        <li>Selecione desde a linha de cabeçalho até a última linha preenchida e copie (Ctrl+C).</li>
        <li>Cole no quadro da aba correspondente aqui embaixo (Ctrl+V).</li>
      </ol>
      <div className="flex flex-col gap-1.5">
        <Rotulo htmlFor={`${base}-f`}>Aba Fornecedores</Rotulo>
        <textarea
          id={`${base}-f`}
          value={fornecedores}
          onChange={(e) => setFornecedores(e.target.value)}
          placeholder={'Telefone\tNome\tAtivo\n5511999999999\tTM\tSim'}
          className={`${CAIXA_TEXTO} min-h-40`}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Rotulo htmlFor={`${base}-d`}>Aba DePara</Rotulo>
        <textarea
          id={`${base}-d`}
          value={depara}
          onChange={(e) => setDepara(e.target.value)}
          placeholder={'Texto encontrado\tProduto padronizado\tStatus\n17 PM 256\tiPhone 17 Pro Max 256GB\tConfirmado'}
          className={`${CAIXA_TEXTO} min-h-40`}
        />
      </div>
      <div>
        <Botao type="submit" carregando={pendente} rotuloCarregando="Importando…" disabled={!fornecedores.trim() && !depara.trim()}>
          Importar
        </Botao>
      </div>
      <Retorno msg={msg} />
    </form>
  )
}
