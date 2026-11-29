'use client'

import Link from 'next/link'
import { useId, useState, useTransition, type FormEvent } from 'react'
import { Retorno } from '@/components/ui/Avisos'
import { Botao } from '@/components/ui/Botao'
import { Campo, Rotulo } from '@/components/ui/Campo'
import type { Fornecedor } from '@/lib/estoque'
import { formatarTelefone } from '@/lib/formatar'
import type { RegraDePara } from '@/lib/listas/leitura'
import type { Resultado } from '@/lib/resultado'
import { registrarLista, removerDePara, resolverErro, salvarDePara, salvarFornecedor } from '../acoes'
import { CAIXA, CAIXA_TEXTO } from './comum'

type Msg = { ok: boolean; texto: string } | null
const FALHA = 'Não foi possível salvar agora. Confira sua conexão e tente de novo.'

function useAcao() {
  const [msg, setMsg] = useState<Msg>(null)
  const [pendente, iniciar] = useTransition()
  function executar<R extends Resultado>(chamada: () => Promise<R>, sucesso: (r: R) => string, aoTerminar?: () => void) {
    setMsg(null)
    iniciar(async () => {
      try {
        const r = await chamada()
        if (!r.ok) return setMsg({ ok: false, texto: r.erro })
        setMsg({ ok: true, texto: sucesso(r) })
        aoTerminar?.()
      } catch {
        setMsg({ ok: false, texto: FALHA })
      }
    })
  }
  return { msg, pendente, executar }
}

/** Colar a lista recebida no WhatsApp. A lista nova do fornecedor substitui a anterior na matriz. */
export function ColarLista({ fornecedores }: { fornecedores: Fornecedor[] }) {
  const base = useId()
  const [fornecedorId, setFornecedorId] = useState(fornecedores[0]?.id ?? '')
  const [texto, setTexto] = useState('')
  const { msg, pendente, executar } = useAcao()

  function enviar(e: FormEvent) {
    e.preventDefault()
    executar(
      () => registrarLista(fornecedorId, texto),
      (r) =>
        `Lista lida: ${r.itens ?? 0} ${r.itens === 1 ? 'preço' : 'preços'}` +
        (r.erros ? ` e ${r.erros} ${r.erros === 1 ? 'trecho' : 'trechos'} sem preço (veja em Listas e erros).` : '.'),
      () => setTexto(''),
    )
  }

  if (!fornecedores.length) {
    return (
      <p className="text-tinta-suave">
        Cadastre os fornecedores primeiro, em{' '}
        <Link href="/fornecedores/cadastro" className="font-semibold text-marca underline">
          Fornecedores
        </Link>
        .
      </p>
    )
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5 sm:max-w-sm">
        <Rotulo htmlFor={`${base}-forn`}>Fornecedor</Rotulo>
        <select id={`${base}-forn`} value={fornecedorId} onChange={(e) => setFornecedorId(e.target.value)} className={CAIXA}>
          {fornecedores.map((f) => (
            <option key={f.id} value={f.id}>
              {f.nome}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1.5">
        <Rotulo htmlFor={`${base}-texto`}>Lista de preços</Rotulo>
        <textarea
          id={`${base}-texto`}
          required
          maxLength={50000}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder={'Cole aqui a mensagem do fornecedor, do jeito que chegou.\nEx.:\n♻️ IPHONE 15 PRO 128GB\n◾️ PRETO R$8900'}
          className={CAIXA_TEXTO}
        />
        <p className="text-sm text-tinta-suave">A lista nova deste fornecedor substitui a anterior na matriz. A anterior fica guardada para a variação de preço.</p>
      </div>
      <div>
        <Botao type="submit" carregando={pendente} rotuloCarregando="Lendo…" disabled={!texto.trim()}>
          Ler e salvar lista
        </Botao>
      </div>
      <Retorno msg={msg} />
      {msg?.ok && (
        <Link href="/fornecedores" className="self-start font-semibold text-marca underline">
          Ver a matriz
        </Link>
      )}
    </form>
  )
}

/** Uma linha de DePara: texto encontrado → produto padronizado (com sugestões dos já usados). */
function LinhaDePara({ texto, produtoAtual, produtos, idRegra, aoRemover }: {
  texto: string
  produtoAtual: string
  produtos: string[]
  idRegra?: string
  aoRemover?: () => void
}) {
  const base = useId()
  const [produto, setProduto] = useState(produtoAtual)
  const { msg, pendente, executar } = useAcao()
  return (
    <li className="flex flex-col gap-2 border-b border-linha py-3 last:border-0">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          executar(() => salvarDePara(texto, produto), () => 'Salvo. A matriz já usa o nome novo.')
        }}
        className="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end"
      >
        <p className="min-w-0 break-words font-mono text-sm text-tinta sm:self-center">{texto}</p>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${base}-p`} className="sr-only">
            Produto padronizado para {texto}
          </label>
          <input id={`${base}-p`} list={`${base}-l`} value={produto} onChange={(e) => setProduto(e.target.value)} className={CAIXA} placeholder="Ex.: iPhone 15 Pro 128GB" />
          <datalist id={`${base}-l`}>
            {produtos.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </div>
        <Botao type="submit" variante="secundario" carregando={pendente} rotuloCarregando="Salvando…" disabled={!produto.trim()}>
          Salvar
        </Botao>
        {idRegra && aoRemover ? (
          <Botao variante="discreto" disabled={pendente} onClick={aoRemover}>
            Remover
          </Botao>
        ) : (
          <span />
        )}
      </form>
      <Retorno msg={msg} />
    </li>
  )
}

export function DePara({ regras, pendentes, produtos }: { regras: RegraDePara[]; pendentes: { texto: string; linhas: number }[]; produtos: string[] }) {
  const { msg, executar } = useAcao()
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="dp-pend" className="flex flex-col gap-2">
        <h2 id="dp-pend" className="font-titulo text-lg font-semibold text-tinta">
          Sem nome padronizado ({pendentes.length})
        </h2>
        {pendentes.length === 0 ? (
          <p className="text-tinta-suave">Todos os modelos das listas atuais já têm nome padronizado.</p>
        ) : (
          <ul aria-label="Modelos sem DePara">
            {pendentes.map((p) => (
              <LinhaDePara key={p.texto} texto={p.texto} produtoAtual="" produtos={produtos} />
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="dp-regras" className="flex flex-col gap-2">
        <h2 id="dp-regras" className="font-titulo text-lg font-semibold text-tinta">
          Regras ({regras.length})
        </h2>
        {regras.length === 0 ? (
          <p className="text-tinta-suave">Nenhuma regra ainda.</p>
        ) : (
          <ul aria-label="Regras de DePara">
            {regras.map((r) => (
              <LinhaDePara
                key={r.id}
                texto={r.texto}
                produtoAtual={r.produto}
                produtos={produtos}
                idRegra={r.id}
                aoRemover={() => executar(() => removerDePara(r.id), () => 'Regra removida.')}
              />
            ))}
          </ul>
        )}
        <Retorno msg={msg} />
      </section>
    </div>
  )
}

export function ResolverErro({ id }: { id: string }) {
  const { msg, pendente, executar } = useAcao()
  return (
    <div className="flex flex-col gap-1">
      <Botao variante="discreto" carregando={pendente} rotuloCarregando="…" onClick={() => executar(() => resolverErro(id), () => 'Marcado como resolvido.')}>
        Marcar como resolvido
      </Botao>
      <Retorno msg={msg} />
    </div>
  )
}

/** Cadastro de um fornecedor (novo quando `fornecedor` é nulo). */
export function FormularioFornecedor({ fornecedor }: { fornecedor: Fornecedor | null }) {
  const [nome, setNome] = useState(fornecedor?.nome ?? '')
  const [telefones, setTelefones] = useState((fornecedor?.telefones ?? []).map(formatarTelefone).join(', '))
  const [ativo, setAtivo] = useState(fornecedor?.ativo ?? true)
  const { msg, pendente, executar } = useAcao()
  const sufixo = fornecedor?.id ?? 'novo'

  function enviar(e: FormEvent) {
    e.preventDefault()
    const lista = telefones
      .split(/[,;\n]/)
      .map((t) => t.replace(/\D/g, ''))
      .filter(Boolean)
    executar(
      () => salvarFornecedor(fornecedor?.id ?? null, { nome, telefones: lista, ativo }),
      () => (fornecedor ? 'Fornecedor salvo.' : 'Fornecedor cadastrado.'),
      () => {
        if (!fornecedor) {
          setNome('')
          setTelefones('')
        }
      },
    )
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <Campo name={`nome-${sufixo}`} id={`forn-nome-${sufixo}`} rotulo="Nome" required maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} />
        <Campo
          name={`tel-${sufixo}`}
          id={`forn-tel-${sufixo}`}
          rotulo="Telefones (WhatsApp)"
          opcional
          inputMode="tel"
          placeholder="(11) 98888-7777, (11) 97777-6666"
          value={telefones}
          onChange={(e) => setTelefones(e.target.value)}
        />
        <Botao type="submit" variante={fornecedor ? 'secundario' : 'primario'} carregando={pendente} rotuloCarregando="Salvando…">
          {fornecedor ? 'Salvar' : 'Cadastrar'}
        </Botao>
      </div>
      {fornecedor && (
        <label className="flex min-h-11 items-center gap-3 text-tinta">
          <input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} className="size-5 accent-marca" />
          Ativo (inativo não aparece para colar lista)
        </label>
      )}
      <Retorno msg={msg} />
    </form>
  )
}
