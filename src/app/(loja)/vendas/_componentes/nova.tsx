'use client'

import { useRouter } from 'next/navigation'
import { useId, useState, useTransition, type FormEvent, type KeyboardEvent } from 'react'
import { Alerta, Retorno } from '@/components/ui/Avisos'
import { Botao } from '@/components/ui/Botao'
import { Campo, Rotulo } from '@/components/ui/Campo'
import { formatarReais, lerReais } from '@/lib/dinheiro'
import { formatarTelefone } from '@/lib/formatar'
import { ROTULO_FORMA, saldoPagamento, subtotalVenda, type Vendavel } from '@/lib/vendas'
import type { DadosVenda } from '@/lib/vendas-acoes'
import { buscarClientes } from '../../clientes/buscar'
import type { ClienteResumo } from '../../clientes/resumo'
import { registrarVenda } from '../acoes'

const CAIXA = 'min-h-11 w-full rounded-lg border border-linha-forte bg-superficie px-3 text-base text-tinta'
const paraTexto = (v: number | null) => (v === null ? '' : v.toFixed(2).replace('.', ','))
const valorOuZero = (t: string) => {
  const v = lerReais(t)
  return Number.isNaN(v) ? 0 : v
}

type Linha = { chave: number; vendavel: Vendavel; quantidade: string; preco: string }
type Pagamento = { chave: number; forma: string; parcelas: string; valor: string }
type Troca = {
  marca: string
  modelo: string
  cor: string
  armazenamento: string
  imei: string
  bateria: string
  estado: string
  situacao: 'em_preparacao' | 'disponivel'
  precoVenda: string
  valor: string
}
const TROCA_VAZIA: Troca = {
  marca: '',
  modelo: '',
  cor: '',
  armazenamento: '',
  imei: '',
  bateria: '',
  estado: '',
  situacao: 'em_preparacao',
  precoVenda: '',
  valor: '',
}
let proxima = 1

export function NovaVenda({ vendaveis, formas, aparelhoInicial }: { vendaveis: Vendavel[]; formas: string[]; aparelhoInicial?: string }) {
  const router = useRouter()
  const base = useId()
  const [cliente, setCliente] = useState<ClienteResumo | null>(null)
  const [escolha, setEscolha] = useState('')
  const [linhas, setLinhas] = useState<Linha[]>(() => {
    // Vindo de "Vender este" na vitrine: o aparelho já entra na lista, se ainda estiver à venda.
    const v = aparelhoInicial ? vendaveis.find((x) => x.id === aparelhoInicial && x.tipo === 'aparelho') : undefined
    return v ? [{ chave: proxima++, vendavel: v, quantidade: '1', preco: paraTexto(v.precoVenda) }] : []
  })
  const [desconto, setDesconto] = useState('')
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([{ chave: proxima++, forma: formas[0] ?? 'pix', parcelas: '1', valor: '' }])
  const [tocado, setTocado] = useState(false)
  const [observacao, setObservacao] = useState('')
  const [troca, setTroca] = useState<Troca | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)
  const [pendente, iniciar] = useTransition()

  const subtotal = subtotalVenda(
    linhas.map((l) => ({ quantidade: l.vendavel.tipo === 'item' ? Number(l.quantidade) || 0 : 1, preco: valorOuZero(l.preco) })),
  )
  const total = Math.max(subtotal - valorOuZero(desconto), 0)
  const valorTroca = troca ? valorOuZero(troca.valor) : 0
  // Enquanto só há uma forma e ninguém mexeu no valor, ela acompanha o que falta (total − troca).
  const pagos = pagamentos.map((p, i) =>
    i === 0 && pagamentos.length === 1 && !tocado ? { ...p, valor: paraTexto(Math.max(total - valorTroca, 0)) } : p,
  )
  const saldo = saldoPagamento(total, [...pagos.map((p) => ({ valor: valorOuZero(p.valor) })), { valor: valorTroca }])
  const usados = new Set(linhas.map((l) => l.vendavel.id))
  const disponiveis = vendaveis.filter((v) => !usados.has(v.id))
  const temAparelho = linhas.some((l) => l.vendavel.tipo === 'aparelho')

  function incluir() {
    const v = vendaveis.find((x) => x.id === escolha)
    if (!v) return
    setLinhas((ls) => [...ls, { chave: proxima++, vendavel: v, quantidade: '1', preco: paraTexto(v.precoVenda) }])
    setEscolha('')
  }

  function mudarPagamento(chave: number, parte: Partial<Pagamento>) {
    // A primeira edição congela o valor que vinha acompanhando o total.
    setTocado(true)
    setPagamentos(pagos.map((p) => (p.chave === chave ? { ...p, ...parte } : p)))
  }

  function enviar(e: FormEvent) {
    e.preventDefault()
    const linhasVenda: DadosVenda['linhas'] = []
    for (const l of linhas) {
      const preco = lerReais(l.preco)
      if (Number.isNaN(preco)) return setMsg({ ok: false, texto: `Preço inválido em “${l.vendavel.descricao}”. Exemplo: 49,90.` })
      linhasVenda.push(
        l.vendavel.tipo === 'aparelho'
          ? { tipo: 'aparelho', aparelhoId: l.vendavel.id, preco }
          : { tipo: 'item', itemId: l.vendavel.id, quantidade: Number(l.quantidade), preco },
      )
    }
    const descontoLido = desconto.trim() ? lerReais(desconto) : 0
    if (Number.isNaN(descontoLido)) return setMsg({ ok: false, texto: 'Desconto inválido. Exemplo: 50,00.' })
    const pags: DadosVenda['pagamentos'] = []
    for (const p of pagos) {
      if (!p.valor.trim()) continue
      const valor = lerReais(p.valor)
      if (Number.isNaN(valor)) return setMsg({ ok: false, texto: 'Valor de pagamento inválido. Exemplo: 300,00.' })
      if (valor === 0) continue
      pags.push({ forma: p.forma, parcelas: p.forma === 'credito' ? Number(p.parcelas) || 1 : undefined, valor })
    }
    let dadosTroca: DadosVenda['troca']
    if (troca) {
      const valor = lerReais(troca.valor)
      if (Number.isNaN(valor)) return setMsg({ ok: false, texto: 'Valor da avaliação inválido. Exemplo: 1.200,00.' })
      const preco = troca.precoVenda.trim() ? lerReais(troca.precoVenda) : undefined
      if (Number.isNaN(preco)) return setMsg({ ok: false, texto: 'Preço de venda do aparelho da troca inválido.' })
      dadosTroca = {
        marca: troca.marca,
        modelo: troca.modelo,
        cor: troca.cor,
        armazenamento: troca.armazenamento,
        imei: troca.imei,
        bateria: troca.bateria ? Number(troca.bateria) : undefined,
        estado: troca.estado,
        situacao: troca.situacao,
        precoVenda: preco,
        valor,
      }
    }
    setMsg(null)
    iniciar(async () => {
      try {
        const r = await registrarVenda({
          clienteId: cliente?.id,
          linhas: linhasVenda,
          desconto: descontoLido,
          pagamentos: pags,
          observacao,
          troca: dadosTroca,
        })
        if (!r.ok) return setMsg({ ok: false, texto: r.erro })
        if (r.id) router.push(`/vendas/${r.id}`)
      } catch {
        setMsg({ ok: false, texto: 'Não foi possível registrar agora. Confira sua conexão e tente de novo.' })
      }
    })
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-8">
      <SecaoCliente cliente={cliente} setCliente={setCliente} obrigatorio={temAparelho || !!troca} />

      <section aria-labelledby={`${base}-itens`} className="flex flex-col gap-4">
        <h2 id={`${base}-itens`} className="font-titulo text-lg font-semibold text-tinta">
          Itens
        </h2>
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Rotulo htmlFor={`${base}-escolha`}>Do estoque</Rotulo>
            <select id={`${base}-escolha`} value={escolha} onChange={(e) => setEscolha(e.target.value)} className={CAIXA}>
              <option value="">{vendaveis.length ? 'Escolha um aparelho, peça ou acessório…' : 'Nada disponível no estoque'}</option>
              <optgroup label="Aparelhos">
                {disponiveis
                  .filter((v) => v.tipo === 'aparelho')
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.descricao}
                      {v.tipo === 'aparelho' && v.imei ? ` · IMEI ${v.imei}` : ''}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Peças e acessórios">
                {disponiveis
                  .filter((v) => v.tipo === 'item')
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.descricao} ({v.tipo === 'item' ? v.saldo : 0} em estoque)
                    </option>
                  ))}
              </optgroup>
            </select>
          </div>
          <Botao variante="secundario" onClick={incluir} disabled={!escolha}>
            Incluir
          </Botao>
        </div>

        {linhas.length === 0 ? (
          <p className="rounded-lg border border-dashed border-linha-forte p-4 text-tinta-suave">Nenhum item ainda. Escolha acima e toque em “Incluir”.</p>
        ) : (
          <ul aria-label="Itens da venda" className="flex flex-col divide-y divide-linha rounded-lg border border-linha">
            {linhas.map((l) => {
              const saldoItem = l.vendavel.tipo === 'item' ? l.vendavel.saldo : 1
              return (
                <li key={l.chave} className="flex flex-col gap-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 break-words font-semibold text-tinta">{l.vendavel.descricao}</p>
                    <Botao
                      variante="discreto"
                      onClick={() => setLinhas((ls) => ls.filter((x) => x.chave !== l.chave))}
                      aria-label={`Tirar ${l.vendavel.descricao}`}
                    >
                      Tirar
                    </Botao>
                  </div>
                  <div className="grid grid-cols-[6rem_1fr] gap-3">
                    {l.vendavel.tipo === 'item' ? (
                      <Campo
                        name={`qtd-${l.chave}`}
                        id={`${base}-qtd-${l.chave}`}
                        rotulo="Qtd."
                        type="number"
                        min={1}
                        max={saldoItem}
                        inputMode="numeric"
                        value={l.quantidade}
                        onChange={(e) => setLinhas((ls) => ls.map((x) => (x.chave === l.chave ? { ...x, quantidade: e.target.value } : x)))}
                      />
                    ) : (
                      <p className="self-end pb-3 text-sm text-tinta-suave">1 unidade</p>
                    )}
                    <Campo
                      name={`preco-${l.chave}`}
                      id={`${base}-preco-${l.chave}`}
                      rotulo="Preço (R$)"
                      inputMode="decimal"
                      placeholder="0,00"
                      value={l.preco}
                      onChange={(e) => setLinhas((ls) => ls.map((x) => (x.chave === l.chave ? { ...x, preco: e.target.value } : x)))}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby={`${base}-pag`} className="flex flex-col gap-4">
        <h2 id={`${base}-pag`} className="font-titulo text-lg font-semibold text-tinta">
          Pagamento
        </h2>
        <SecaoTroca troca={troca} setTroca={setTroca} />
        <Campo name="desconto" rotulo="Desconto (R$)" opcional inputMode="decimal" placeholder="0,00" value={desconto} onChange={(e) => setDesconto(e.target.value)} className="sm:max-w-xs" />
        <ul className="flex flex-col gap-3">
          {pagos.map((p, i) => (
            <li key={p.chave} className="grid gap-3 sm:grid-cols-[1fr_8rem_1fr_auto] sm:items-end">
              <div className="flex flex-col gap-1.5">
                <Rotulo htmlFor={`${base}-forma-${p.chave}`}>Forma {pagos.length > 1 ? i + 1 : ''}</Rotulo>
                <select id={`${base}-forma-${p.chave}`} value={p.forma} onChange={(e) => mudarPagamento(p.chave, { forma: e.target.value })} className={CAIXA}>
                  {formas.map((f) => (
                    <option key={f} value={f}>
                      {ROTULO_FORMA[f] ?? f}
                    </option>
                  ))}
                </select>
              </div>
              {p.forma === 'credito' ? (
                <Campo
                  name={`parcelas-${p.chave}`}
                  id={`${base}-parcelas-${p.chave}`}
                  rotulo="Parcelas"
                  type="number"
                  min={1}
                  max={24}
                  inputMode="numeric"
                  value={p.parcelas}
                  onChange={(e) => mudarPagamento(p.chave, { parcelas: e.target.value })}
                />
              ) : (
                <span className="hidden sm:block" />
              )}
              <Campo
                name={`valor-${p.chave}`}
                id={`${base}-valor-${p.chave}`}
                rotulo="Valor (R$)"
                inputMode="decimal"
                placeholder="0,00"
                value={p.valor}
                onChange={(e) => mudarPagamento(p.chave, { valor: e.target.value })}
              />
              {pagos.length > 1 ? (
                <Botao variante="discreto" onClick={() => { setTocado(true); setPagamentos(pagos.filter((x) => x.chave !== p.chave)) }}>
                  Tirar
                </Botao>
              ) : (
                <span className="hidden sm:block" />
              )}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Botao
            variante="secundario"
            onClick={() => {
              setTocado(true)
              setPagamentos([...pagos, { chave: proxima++, forma: formas.find((f) => f !== pagos.at(-1)?.forma) ?? formas[0], parcelas: '1', valor: saldo > 0 ? paraTexto(saldo) : '' }])
            }}
          >
            + Outra forma
          </Botao>
        </div>
      </section>

      <Campo name="observacao" rotulo="Observação" opcional value={observacao} onChange={(e) => setObservacao(e.target.value)} />

      <div className="rodape-acao flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-6 gap-y-1 text-tinta sm:min-w-72">
          <dt className="text-tinta-suave">Subtotal</dt>
          <dd className="numeros text-right">{formatarReais(subtotal)}</dd>
          <dt className="text-tinta-suave">Desconto</dt>
          <dd className="numeros text-right">{formatarReais(valorOuZero(desconto))}</dd>
          <dt className="font-semibold">Total</dt>
          <dd className="numeros text-right text-3xl leading-tight font-extrabold tracking-tight">{formatarReais(total)}</dd>
          {troca && (
            <>
              <dt className="text-tinta-suave">Aparelho na troca</dt>
              <dd className="numeros text-right">− {formatarReais(valorTroca)}</dd>
            </>
          )}
        </dl>
        {linhas.length > 0 && saldo !== 0 && (
          <p className="text-sobre-sinal-suave sm:order-last sm:basis-full">{saldo > 0 ? `Falta receber ${formatarReais(saldo)}.` : `Os pagamentos passam do total em ${formatarReais(-saldo)}.`}</p>
        )}
        <div>
          <Botao type="submit" carregando={pendente} rotuloCarregando="Registrando…" disabled={linhas.length === 0} className="min-h-14 w-full px-8 text-lg sm:w-auto">
            Concluir venda
          </Botao>
        </div>
        <Retorno msg={msg} />
      </div>
    </form>
  )
}

/** Aparelho do cliente na troca: avaliação, estado e quanto abate (spec 10.2). */
function SecaoTroca({ troca, setTroca }: { troca: Troca | null; setTroca: (t: Troca | null) => void }) {
  const base = useId()
  const mudar = (parte: Partial<Troca>) => troca && setTroca({ ...troca, ...parte })
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-linha p-4">
      <label className="flex min-h-11 items-center gap-3 font-semibold text-tinta">
        <input
          type="checkbox"
          checked={!!troca}
          onChange={(e) => setTroca(e.target.checked ? { ...TROCA_VAZIA } : null)}
          className="size-5 accent-marca"
        />
        Cliente vai dar um aparelho na troca
      </label>
      {troca && (
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              ['marca', 'Marca do aparelho da troca', false],
              ['modelo', 'Modelo do aparelho da troca', false],
              ['cor', 'Cor', true],
              ['armazenamento', 'Armazenamento', true],
              ['imei', 'IMEI ou nº de série', true],
              ['bateria', 'Saúde da bateria (%)', true],
            ] as const
          ).map(([campo, rotulo, opc]) => (
            <Campo
              key={campo}
              name={`troca-${campo}`}
              id={`${base}-${campo}`}
              rotulo={rotulo}
              opcional={opc}
              inputMode={campo === 'imei' || campo === 'bateria' ? 'numeric' : undefined}
              value={troca[campo]}
              onChange={(e) => mudar({ [campo]: e.target.value })}
            />
          ))}
          <Campo
            className="sm:col-span-2"
            name="troca-estado"
            id={`${base}-estado`}
            rotulo="Estado do aparelho"
            opcional
            placeholder="Ex.: tela riscada, Face ID funcionando, sem caixa"
            value={troca.estado}
            onChange={(e) => mudar({ estado: e.target.value })}
          />
          <Campo
            name="troca-valor"
            id={`${base}-valor`}
            rotulo="Valor da avaliação (R$)"
            inputMode="decimal"
            placeholder="0,00"
            value={troca.valor}
            onChange={(e) => mudar({ valor: e.target.value })}
            dica="Abate do total e vira o custo do aparelho no estoque."
          />
          <div className="flex flex-col gap-1.5">
            <Rotulo htmlFor={`${base}-sit`}>Entra no estoque como</Rotulo>
            <select
              id={`${base}-sit`}
              value={troca.situacao}
              onChange={(e) => mudar({ situacao: e.target.value as Troca['situacao'] })}
              className={CAIXA}
            >
              <option value="em_preparacao">Em preparação</option>
              <option value="disponivel">Disponível para venda</option>
            </select>
          </div>
          <Campo
            name="troca-preco"
            id={`${base}-preco`}
            rotulo="Preço de venda depois (R$)"
            opcional
            inputMode="decimal"
            placeholder="0,00"
            value={troca.precoVenda}
            onChange={(e) => mudar({ precoVenda: e.target.value })}
          />
        </div>
      )}
    </div>
  )
}

/** Cliente da venda: busca pelo servidor (o termo pode ser CPF, então nunca vai para a URL). */
function SecaoCliente({
  cliente,
  setCliente,
  obrigatorio,
}: {
  cliente: ClienteResumo | null
  setCliente: (c: ClienteResumo | null) => void
  obrigatorio: boolean
}) {
  const [termo, setTermo] = useState('')
  const [achados, setAchados] = useState<ClienteResumo[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [pendente, iniciar] = useTransition()

  function buscar() {
    if (!termo.trim()) return
    setErro(null)
    iniciar(async () => {
      try {
        setAchados(await buscarClientes(termo))
      } catch {
        setErro('Não foi possível buscar agora. Tente de novo.')
      }
    })
  }

  function aoTeclar(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault()
      buscar()
    }
  }

  return (
    <section aria-labelledby="venda-cliente" className="flex flex-col gap-3">
      <h2 id="venda-cliente" className="font-titulo text-lg font-semibold text-tinta">
        Cliente
      </h2>
      <p className="text-sm text-tinta-suave">
        {obrigatorio ? 'Obrigatório: venda de aparelho tem garantia no nome do cliente.' : 'Opcional para peça e acessório no balcão.'}
      </p>
      {cliente ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-marca bg-marca-suave px-3 py-2">
          <p className="min-w-0 text-marca-forte">
            <span className="font-semibold">{cliente.nome}</span> <span className="numeros">{formatarTelefone(cliente.telefone)}</span>
          </p>
          <Botao variante="secundario" onClick={() => setCliente(null)}>
            Trocar cliente
          </Botao>
        </div>
      ) : (
        <>
          <div className="flex items-end gap-2">
            <Campo
              className="min-w-0 flex-1"
              id="venda-busca-cliente"
              name="buscaCliente"
              rotulo="Buscar cliente"
              type="search"
              placeholder="Nome, telefone, CPF ou IMEI"
              autoComplete="off"
              value={termo}
              onChange={(e) => setTermo(e.target.value)}
              onKeyDown={aoTeclar}
            />
            <Botao variante="secundario" onClick={buscar} carregando={pendente} rotuloCarregando="Buscando…">
              Buscar
            </Botao>
          </div>
          {erro && <Alerta>{erro}</Alerta>}
          {achados && achados.length === 0 && (
            <p className="rounded-lg border border-dashed border-linha-forte p-4 text-tinta-suave">
              Nenhum cliente encontrado. Cadastre o cliente em Clientes e volte aqui.
            </p>
          )}
          {achados && achados.length > 0 && (
            <ul aria-label="Clientes encontrados" className="flex max-h-72 flex-col gap-1 overflow-y-auto">
              {achados.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setCliente(c)
                      setAchados(null)
                      setTermo('')
                    }}
                    className="flex min-h-11 w-full flex-wrap items-center justify-between gap-x-4 rounded-lg border border-linha px-3 py-2 text-left hover:bg-superficie-2"
                  >
                    <span className="font-semibold text-tinta">{c.nome}</span>
                    <span className="numeros text-tinta-suave">{formatarTelefone(c.telefone)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}
