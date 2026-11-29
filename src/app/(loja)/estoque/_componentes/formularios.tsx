'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent } from 'react'
import { Retorno } from '@/components/ui/Avisos'
import { Botao } from '@/components/ui/Botao'
import { Campo, Rotulo } from '@/components/ui/Campo'
import { lerReais } from '@/lib/dinheiro'
import {
  MOTIVOS_SAIDA,
  ROTULO_MOTIVO,
  ROTULO_SITUACAO,
  ROTULO_TIPO_ITEM,
  type Aparelho,
  type ItemEstoque,
  type MotivoSaida,
  type TipoItem,
} from '@/lib/estoque'
import type { Resultado } from '@/lib/resultado'
import { SITUACOES_EDITAVEIS } from '@/lib/validacoes'
import { registrarSaida, salvarAparelho, salvarItem } from '../acoes'
import { CAIXA } from './comum'

type Msg = { ok: boolean; texto: string } | null
const FALHA_REDE = 'Não foi possível salvar agora. Confira sua conexão e tente de novo.'

function useAcao() {
  const [msg, setMsg] = useState<Msg>(null)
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
        setMsg({ ok: false, texto: FALHA_REDE })
      }
    })
  }
  return { msg, setMsg, pendente, executar }
}

/** Valor em reais opcional: vazio vira `undefined`; texto inválido vira `NaN`. */
const reaisOpcional = (t: string) => (t.trim() === '' ? undefined : lerReais(t))
const paraTexto = (v: number | null) => (v === null ? '' : v.toFixed(2).replace('.', ','))

/** Cadastro do item: nome, tipo, mínimo, preço de venda e se está ativo. A quantidade vem das entradas. */
export function FormularioItem({ item, bloqueado }: { item: ItemEstoque | null; bloqueado: boolean }) {
  const router = useRouter()
  const { msg, setMsg, pendente, executar } = useAcao()
  const [tipo, setTipo] = useState<TipoItem>(item?.tipo ?? 'peca')
  const [ativo, setAtivo] = useState(item?.ativo ?? true)

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const preco = reaisOpcional(String(f.get('precoVenda') ?? ''))
    if (Number.isNaN(preco)) return setMsg({ ok: false, texto: 'Preço de venda inválido. Exemplo: 49,90.' })
    const dados = {
      tipo,
      nome: String(f.get('nome') ?? ''),
      estoqueMinimo: Number(f.get('estoqueMinimo') || 0),
      precoVenda: preco,
      ativo,
    }
    if (!item) {
      setMsg(null)
      executar(
        async () => {
          const r = await salvarItem(null, dados)
          if (r.ok && r.id) router.push(`/estoque/itens/${r.id}`)
          return r
        },
        'Item cadastrado.',
      )
      return
    }
    executar(() => salvarItem(item.id, dados), 'Alterações salvas.')
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4">
      <fieldset disabled={bloqueado} className="flex flex-col gap-4">
        <legend className="sr-only">Cadastro do item</legend>
        <Campo name="nome" rotulo="Nome" required maxLength={100} defaultValue={item?.nome} placeholder="Ex.: Tela iPhone 11 incell" />
        <div className="flex flex-col gap-1.5">
          <Rotulo htmlFor="item-tipo">Tipo</Rotulo>
          <select id="item-tipo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoItem)} className={CAIXA}>
            {Object.entries(ROTULO_TIPO_ITEM).map(([v, r]) => (
              <option key={v} value={v}>
                {r}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo
            name="estoqueMinimo"
            rotulo="Estoque mínimo"
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            defaultValue={item?.estoqueMinimo ?? 0}
            dica="Avisa para repor ao chegar neste número. 0 = sem aviso."
          />
          <Campo
            name="precoVenda"
            rotulo="Preço de venda (R$)"
            opcional
            inputMode="decimal"
            placeholder="0,00"
            defaultValue={paraTexto(item?.precoVenda ?? null)}
          />
        </div>
        {item && (
          <label className="flex min-h-11 items-center gap-3 text-tinta">
            <input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} className="size-5 accent-marca" />
            Ativo (desmarque para esconder das entradas)
          </label>
        )}
        <div>
          <Botao type="submit" carregando={pendente} rotuloCarregando="Salvando…">
            {item ? 'Salvar alterações' : 'Cadastrar item'}
          </Botao>
        </div>
      </fieldset>
      <Retorno msg={msg} />
    </form>
  )
}

/** Dados do aparelho e situação (em preparação, disponível, reservado). Venda e baixa têm caminho próprio. */
export function FormularioAparelho({ aparelho, bloqueado }: { aparelho: Aparelho; bloqueado: boolean }) {
  const { msg, setMsg, pendente, executar } = useAcao()

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const texto = (k: string) => String(f.get(k) ?? '')
    const preco = reaisOpcional(texto('precoVenda'))
    if (Number.isNaN(preco)) return setMsg({ ok: false, texto: 'Preço de venda inválido. Exemplo: 2.500,00.' })
    executar(
      () =>
        salvarAparelho(aparelho.id, {
          marca: texto('marca'),
          modelo: texto('modelo'),
          cor: texto('cor'),
          armazenamento: texto('armazenamento'),
          condicao: texto('condicao') as 'novo' | 'seminovo',
          bateria: texto('bateria') ? Number(texto('bateria')) : undefined,
          imei: texto('imei'),
          precoVenda: preco,
          situacao: texto('situacao') as (typeof SITUACOES_EDITAVEIS)[number],
          observacao: texto('observacao'),
        }),
      'Alterações salvas.',
    )
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4">
      <fieldset disabled={bloqueado} className="flex flex-col gap-4">
        <legend className="sr-only">Dados do aparelho</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo name="marca" rotulo="Marca" required defaultValue={aparelho.marca} />
          <Campo name="modelo" rotulo="Modelo" required defaultValue={aparelho.modelo} />
          <Campo name="cor" rotulo="Cor" opcional defaultValue={aparelho.cor ?? ''} />
          <Campo name="armazenamento" rotulo="Armazenamento" opcional defaultValue={aparelho.armazenamento ?? ''} placeholder="Ex.: 128 GB" />
          <div className="flex flex-col gap-1.5">
            <Rotulo htmlFor="ap-condicao">Condição</Rotulo>
            <select id="ap-condicao" name="condicao" defaultValue={aparelho.condicao} className={CAIXA}>
              <option value="novo">Novo</option>
              <option value="seminovo">Seminovo</option>
            </select>
          </div>
          <Campo name="bateria" rotulo="Saúde da bateria (%)" opcional type="number" min={0} max={100} defaultValue={aparelho.bateria ?? ''} />
          <Campo name="imei" rotulo="IMEI ou nº de série" opcional defaultValue={aparelho.imei ?? ''} inputMode="numeric" />
          <Campo name="precoVenda" rotulo="Preço de venda (R$)" opcional inputMode="decimal" defaultValue={paraTexto(aparelho.precoVenda)} />
          <div className="flex flex-col gap-1.5">
            <Rotulo htmlFor="ap-situacao">Situação</Rotulo>
            <select id="ap-situacao" name="situacao" defaultValue={aparelho.situacao} className={CAIXA}>
              {SITUACOES_EDITAVEIS.map((s) => (
                <option key={s} value={s}>
                  {ROTULO_SITUACAO[s]}
                </option>
              ))}
            </select>
          </div>
        </div>
        <Campo name="observacao" rotulo="Observação" opcional defaultValue={aparelho.observacao ?? ''} />
        <div>
          <Botao type="submit" carregando={pendente} rotuloCarregando="Salvando…">
            Salvar alterações
          </Botao>
        </div>
      </fieldset>
      <Retorno msg={msg} />
    </form>
  )
}

/** Saída manual: perda, devolução ao fornecedor ou ajuste. Para aparelho, a quantidade é sempre 1. */
export function Saida({ itemId, aparelhoId, saldo }: { itemId?: string; aparelhoId?: string; saldo: number }) {
  const { msg, pendente, executar } = useAcao()
  const [motivo, setMotivo] = useState<MotivoSaida>('perda')
  const [quantidade, setQuantidade] = useState('1')
  const [observacao, setObservacao] = useState('')
  const [confirmar, setConfirmar] = useState(false)

  if (saldo <= 0) return <p className="text-tinta-suave">Sem saldo para dar saída.</p>

  function enviar(e: FormEvent) {
    e.preventDefault()
    if (aparelhoId && !confirmar) return setConfirmar(true)
    executar(
      () => registrarSaida(itemId ? { itemId } : { aparelhoId }, { motivo, quantidade: Number(quantidade), observacao }),
      'Saída registrada.',
      () => {
        setQuantidade('1')
        setObservacao('')
        setConfirmar(false)
      },
    )
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Rotulo htmlFor="saida-motivo">Motivo</Rotulo>
          <select id="saida-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value as MotivoSaida)} className={CAIXA}>
            {MOTIVOS_SAIDA.map((m) => (
              <option key={m} value={m}>
                {ROTULO_MOTIVO[m]}
              </option>
            ))}
          </select>
        </div>
        {itemId && (
          <Campo
            name="quantidadeSaida"
            rotulo="Quantidade"
            type="number"
            min={1}
            max={saldo}
            step={1}
            inputMode="numeric"
            value={quantidade}
            onChange={(e) => setQuantidade(e.target.value)}
            dica={`Há ${saldo} em estoque.`}
          />
        )}
      </div>
      <Campo name="observacaoSaida" rotulo="Observação" opcional value={observacao} onChange={(e) => setObservacao(e.target.value)} />
      {confirmar && (
        <p role="alert" className="text-sobre-sinal-suave">
          O aparelho sai do estoque e não volta mais por aqui. Confirme abaixo.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Botao type="submit" variante={confirmar ? 'perigo' : 'secundario'} carregando={pendente} rotuloCarregando="Registrando…">
          {confirmar ? 'Confirmar saída' : 'Registrar saída'}
        </Botao>
        {confirmar && (
          <Botao variante="discreto" onClick={() => setConfirmar(false)}>
            Cancelar
          </Botao>
        )}
      </div>
      <Retorno msg={msg} />
    </form>
  )
}
