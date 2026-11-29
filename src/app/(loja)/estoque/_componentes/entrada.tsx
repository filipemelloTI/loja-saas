'use client'

import { useRouter } from 'next/navigation'
import { useId, useState, useTransition, type FormEvent } from 'react'
import { Retorno } from '@/components/ui/Avisos'
import { Botao } from '@/components/ui/Botao'
import { Campo, Rotulo } from '@/components/ui/Campo'
import { formatarReais, lerReais } from '@/lib/dinheiro'
import { ROTULO_TIPO_ITEM, totalEntrada, type Fornecedor, type MotivoEntrada, type TipoItem } from '@/lib/estoque'
import type { DadosEntrada } from '@/lib/estoque-acoes'
import type { CompraInicial } from '@/lib/listas/comprar'
import { registrarEntrada, salvarFornecedor } from '../acoes'
import { CAIXA } from './comum'

type Msg = { ok: boolean; texto: string } | null
type ItemSimples = { id: string; nome: string; tipo: TipoItem }

const NOVO = '__novo__'
const MOTIVOS: { valor: MotivoEntrada; rotulo: string; dica: string }[] = [
  { valor: 'compra', rotulo: 'Compra de fornecedor', dica: 'Mercadoria comprada agora.' },
  { valor: 'inventario', rotulo: 'Inventário inicial', dica: 'O que já estava na loja antes de usar o sistema.' },
  { valor: 'devolucao_cliente', rotulo: 'Devolução de cliente', dica: 'Volta pelo custo médio atual.' },
]
const ROTULO_FORMA: Record<string, string> = { pix: 'Pix', dinheiro: 'Dinheiro', debito: 'Débito', credito: 'Crédito' }

type LinhaItem = { chave: number; tipo: 'item'; itemId: string; nome: string; tipoItem: TipoItem; quantidade: string; custo: string }
type LinhaAparelho = {
  chave: number
  tipo: 'aparelho'
  marca: string
  modelo: string
  cor: string
  armazenamento: string
  condicao: 'novo' | 'seminovo'
  bateria: string
  imei: string
  precoVenda: string
  situacao: 'disponivel' | 'em_preparacao'
  custo: string
}
type Linha = LinhaItem | LinhaAparelho

let proxima = 1
const novaLinhaItem = (itens: ItemSimples[]): LinhaItem => ({
  chave: proxima++,
  tipo: 'item',
  itemId: itens.length ? '' : NOVO,
  nome: '',
  tipoItem: 'peca',
  quantidade: '1',
  custo: '',
})
const novaLinhaAparelho = (): LinhaAparelho => ({
  chave: proxima++,
  tipo: 'aparelho',
  marca: '',
  modelo: '',
  cor: '',
  armazenamento: '',
  condicao: 'seminovo',
  bateria: '',
  imei: '',
  precoVenda: '',
  situacao: 'disponivel',
  custo: '',
})

const hojeSP = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
const reais = (t: string) => (t.trim() === '' ? undefined : lerReais(t))

/** Primeira linha quando a entrada vem de "Comprar deste fornecedor". */
function linhaDaCompra(compra: CompraInicial): Linha {
  const custo = compra.custo.toFixed(2).replace('.', ',')
  if (compra.tipo === 'aparelho')
    return { ...novaLinhaAparelho(), marca: compra.marca, modelo: compra.modelo, cor: compra.cor, condicao: compra.condicao, custo }
  return { chave: proxima++, tipo: 'item', itemId: NOVO, nome: compra.nome, tipoItem: 'acessorio', quantidade: '1', custo }
}

export function FormularioEntrada({
  itens,
  fornecedores: iniciais,
  formas,
  compra = null,
}: {
  itens: ItemSimples[]
  fornecedores: Fornecedor[]
  formas: string[]
  /** Vindo da matriz de fornecedores: compra já com fornecedor e a primeira linha preenchida. */
  compra?: CompraInicial | null
}) {
  const router = useRouter()
  const base = useId()
  const [msg, setMsg] = useState<Msg>(null)
  const [pendente, iniciar] = useTransition()
  const [motivo, setMotivo] = useState<MotivoEntrada>(compra || iniciais.length ? 'compra' : 'inventario')
  const [fornecedores, setFornecedores] = useState(iniciais)
  const [fornecedorId, setFornecedorId] = useState(compra?.fornecedorId ?? '')
  const [novoForn, setNovoForn] = useState<{ nome: string; telefone: string } | null>(null)
  const [data, setData] = useState(hojeSP)
  const [forma, setForma] = useState(formas[0] ?? '')
  const [observacao, setObservacao] = useState('')
  const [linhas, setLinhas] = useState<Linha[]>(() => [compra ? linhaDaCompra(compra) : novaLinhaItem(itens)])

  const ehCompra = motivo === 'compra'
  const total = totalEntrada(
    linhas.map((l) => ({ quantidade: l.tipo === 'item' ? Number(l.quantidade) || 0 : 1, custo: reais(l.custo) || 0 })),
  )

  function mudar<T extends Linha>(chave: number, parte: Partial<T>) {
    setLinhas((ls) => ls.map((l) => (l.chave === chave ? ({ ...l, ...parte } as Linha) : l)))
  }

  function criarFornecedor() {
    if (!novoForn) return
    setMsg(null)
    iniciar(async () => {
      try {
        const telefone = novoForn.telefone.replace(/\D/g, '')
        const r = await salvarFornecedor(null, { nome: novoForn.nome, telefones: telefone ? [telefone] : [], ativo: true })
        if (!r.ok) return setMsg({ ok: false, texto: r.erro })
        if (r.id) {
          setFornecedores((fs) => [...fs, { id: r.id!, nome: novoForn.nome.trim(), telefones: telefone ? [telefone] : [], ativo: true }])
          setFornecedorId(r.id)
        }
        setNovoForn(null)
        setMsg({ ok: true, texto: 'Fornecedor cadastrado.' })
      } catch {
        setMsg({ ok: false, texto: 'Não foi possível salvar agora. Confira sua conexão e tente de novo.' })
      }
    })
  }

  function enviar(e: FormEvent) {
    e.preventDefault()
    const convertidas: DadosEntrada['linhas'] = []
    for (const [i, l] of linhas.entries()) {
      const custo = reais(l.custo)
      if (Number.isNaN(custo)) return setMsg({ ok: false, texto: `Linha ${i + 1}: custo inválido. Exemplo: 120,00.` })
      if (l.tipo === 'item') {
        if (!l.itemId) return setMsg({ ok: false, texto: `Linha ${i + 1}: escolha o item.` })
        convertidas.push({
          tipo: 'item',
          itemId: l.itemId === NOVO ? undefined : l.itemId,
          nome: l.itemId === NOVO ? l.nome : undefined,
          tipoItem: l.itemId === NOVO ? l.tipoItem : undefined,
          quantidade: Number(l.quantidade),
          custo,
        })
      } else {
        const preco = reais(l.precoVenda)
        if (Number.isNaN(preco)) return setMsg({ ok: false, texto: `Linha ${i + 1}: preço de venda inválido.` })
        if (custo === undefined) return setMsg({ ok: false, texto: `Linha ${i + 1}: informe o custo do aparelho.` })
        convertidas.push({
          tipo: 'aparelho',
          marca: l.marca,
          modelo: l.modelo,
          cor: l.cor,
          armazenamento: l.armazenamento,
          condicao: l.condicao,
          bateria: l.bateria ? Number(l.bateria) : undefined,
          imei: l.imei,
          precoVenda: preco,
          situacao: l.situacao,
          custo,
        })
      }
    }
    setMsg(null)
    iniciar(async () => {
      try {
        const r = await registrarEntrada({
          motivo,
          fornecedorId: ehCompra ? fornecedorId : undefined,
          data: ehCompra ? data : undefined,
          formaPagamento: ehCompra ? forma : undefined,
          observacao,
          linhas: convertidas,
        })
        if (!r.ok) return setMsg({ ok: false, texto: r.erro })
        router.push('/estoque')
      } catch {
        setMsg({ ok: false, texto: 'Não foi possível salvar agora. Confira sua conexão e tente de novo.' })
      }
    })
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 font-titulo text-lg font-semibold text-tinta">Motivo da entrada</legend>
        {MOTIVOS.map((m) => (
          <label key={m.valor} className="flex min-h-11 items-start gap-3 text-tinta">
            <input
              type="radio"
              name="motivo"
              value={m.valor}
              checked={motivo === m.valor}
              onChange={() => setMotivo(m.valor)}
              className="mt-1 size-5 accent-marca"
            />
            <span className="flex flex-col">
              <span className="font-semibold">{m.rotulo}</span>
              <span className="text-sm text-tinta-suave">{m.dica}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {ehCompra && (
        <fieldset className="flex flex-col gap-4">
          <legend className="mb-2 font-titulo text-lg font-semibold text-tinta">Compra</legend>
          {novoForn ? (
            <div className="flex flex-col gap-3 rounded-lg border border-linha p-4">
              <Campo name="fornNome" rotulo="Nome do fornecedor" value={novoForn.nome} onChange={(e) => setNovoForn({ ...novoForn, nome: e.target.value })} />
              <Campo
                name="fornTelefone"
                rotulo="Telefone com DDD"
                opcional
                inputMode="tel"
                value={novoForn.telefone}
                onChange={(e) => setNovoForn({ ...novoForn, telefone: e.target.value })}
              />
              <div className="flex flex-wrap gap-2">
                <Botao variante="secundario" onClick={criarFornecedor} carregando={pendente} rotuloCarregando="Salvando…">
                  Salvar fornecedor
                </Botao>
                <Botao variante="discreto" onClick={() => setNovoForn(null)}>
                  Cancelar
                </Botao>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-end gap-2">
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <Rotulo htmlFor={`${base}-forn`}>Fornecedor</Rotulo>
                <select id={`${base}-forn`} value={fornecedorId} onChange={(e) => setFornecedorId(e.target.value)} className={CAIXA}>
                  <option value="">Escolha…</option>
                  {fornecedores.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nome}
                    </option>
                  ))}
                </select>
              </div>
              <Botao variante="secundario" onClick={() => setNovoForn({ nome: '', telefone: '' })}>
                Novo fornecedor
              </Botao>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo name="data" rotulo="Data da compra" type="date" value={data} onChange={(e) => setData(e.target.value)} />
            <div className="flex flex-col gap-1.5">
              <Rotulo htmlFor={`${base}-forma`}>Forma de pagamento</Rotulo>
              <select id={`${base}-forma`} value={forma} onChange={(e) => setForma(e.target.value)} className={CAIXA}>
                {formas.map((f) => (
                  <option key={f} value={f}>
                    {ROTULO_FORMA[f] ?? f}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </fieldset>
      )}

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 font-titulo text-lg font-semibold text-tinta">O que entrou</legend>
        <ol className="flex flex-col gap-4">
          {linhas.map((l, i) => (
            <li key={l.chave} aria-label={`Linha ${i + 1}`} className="flex flex-col gap-3 rounded-lg border border-linha p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="sobrancelha">
                  {i + 1}. {l.tipo === 'item' ? 'Peça ou acessório' : 'Aparelho'}
                </p>
                {linhas.length > 1 && (
                  <Botao variante="discreto" onClick={() => setLinhas((ls) => ls.filter((x) => x.chave !== l.chave))}>
                    Tirar
                  </Botao>
                )}
              </div>
              {l.tipo === 'item' ? (
                <>
                  <div className="flex flex-col gap-1.5">
                    <Rotulo htmlFor={`${base}-item-${l.chave}`}>Item</Rotulo>
                    <select
                      id={`${base}-item-${l.chave}`}
                      value={l.itemId}
                      onChange={(e) => mudar<LinhaItem>(l.chave, { itemId: e.target.value })}
                      className={CAIXA}
                    >
                      <option value="">Escolha…</option>
                      {itens.map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.nome}
                        </option>
                      ))}
                      <option value={NOVO}>+ Item novo</option>
                    </select>
                  </div>
                  {l.itemId === NOVO && (
                    <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
                      <Campo
                        name={`nome-${l.chave}`}
                        id={`${base}-nome-${l.chave}`}
                        rotulo="Nome do item novo"
                        value={l.nome}
                        onChange={(e) => mudar<LinhaItem>(l.chave, { nome: e.target.value })}
                      />
                      <div className="flex flex-col gap-1.5">
                        <Rotulo htmlFor={`${base}-tipo-${l.chave}`}>Tipo</Rotulo>
                        <select
                          id={`${base}-tipo-${l.chave}`}
                          value={l.tipoItem}
                          onChange={(e) => mudar<LinhaItem>(l.chave, { tipoItem: e.target.value as TipoItem })}
                          className={CAIXA}
                        >
                          {Object.entries(ROTULO_TIPO_ITEM).map(([v, r]) => (
                            <option key={v} value={v}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Campo
                      name={`qtd-${l.chave}`}
                      id={`${base}-qtd-${l.chave}`}
                      rotulo="Quantidade"
                      type="number"
                      min={1}
                      step={1}
                      inputMode="numeric"
                      value={l.quantidade}
                      onChange={(e) => mudar<LinhaItem>(l.chave, { quantidade: e.target.value })}
                    />
                    <Campo
                      name={`custo-${l.chave}`}
                      id={`${base}-custo-${l.chave}`}
                      rotulo="Custo por unidade (R$)"
                      opcional={motivo === 'devolucao_cliente'}
                      inputMode="decimal"
                      placeholder="0,00"
                      value={l.custo}
                      onChange={(e) => mudar<LinhaItem>(l.chave, { custo: e.target.value })}
                      dica={motivo === 'devolucao_cliente' ? 'Em branco: usa o custo médio atual.' : undefined}
                    />
                  </div>
                </>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      ['marca', 'Marca', false],
                      ['modelo', 'Modelo', false],
                      ['cor', 'Cor', true],
                      ['armazenamento', 'Armazenamento', true],
                      ['imei', 'IMEI ou nº de série', true],
                      ['bateria', 'Saúde da bateria (%)', true],
                    ] as const
                  ).map(([campo, rotulo, opc]) => (
                    <Campo
                      key={campo}
                      name={`${campo}-${l.chave}`}
                      id={`${base}-${campo}-${l.chave}`}
                      rotulo={rotulo}
                      opcional={opc}
                      inputMode={campo === 'imei' || campo === 'bateria' ? 'numeric' : undefined}
                      value={l[campo]}
                      onChange={(e) => mudar<LinhaAparelho>(l.chave, { [campo]: e.target.value })}
                    />
                  ))}
                  <div className="flex flex-col gap-1.5">
                    <Rotulo htmlFor={`${base}-cond-${l.chave}`}>Condição</Rotulo>
                    <select
                      id={`${base}-cond-${l.chave}`}
                      value={l.condicao}
                      onChange={(e) => mudar<LinhaAparelho>(l.chave, { condicao: e.target.value as 'novo' | 'seminovo' })}
                      className={CAIXA}
                    >
                      <option value="seminovo">Seminovo</option>
                      <option value="novo">Novo</option>
                    </select>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Rotulo htmlFor={`${base}-sit-${l.chave}`}>Situação</Rotulo>
                    <select
                      id={`${base}-sit-${l.chave}`}
                      value={l.situacao}
                      onChange={(e) => mudar<LinhaAparelho>(l.chave, { situacao: e.target.value as 'disponivel' | 'em_preparacao' })}
                      className={CAIXA}
                    >
                      <option value="disponivel">Disponível para venda</option>
                      <option value="em_preparacao">Em preparação</option>
                    </select>
                  </div>
                  <Campo
                    name={`custo-${l.chave}`}
                    id={`${base}-custo-${l.chave}`}
                    rotulo="Custo (R$)"
                    inputMode="decimal"
                    placeholder="0,00"
                    value={l.custo}
                    onChange={(e) => mudar<LinhaAparelho>(l.chave, { custo: e.target.value })}
                  />
                  <Campo
                    name={`preco-${l.chave}`}
                    id={`${base}-preco-${l.chave}`}
                    rotulo="Preço de venda (R$)"
                    opcional
                    inputMode="decimal"
                    placeholder="0,00"
                    value={l.precoVenda}
                    onChange={(e) => mudar<LinhaAparelho>(l.chave, { precoVenda: e.target.value })}
                  />
                </div>
              )}
            </li>
          ))}
        </ol>
        {linhas.length < 50 && (
          <div className="flex flex-wrap gap-2">
            <Botao variante="secundario" onClick={() => setLinhas((ls) => [...ls, novaLinhaItem(itens)])}>
              + Peça ou acessório
            </Botao>
            <Botao variante="secundario" onClick={() => setLinhas((ls) => [...ls, novaLinhaAparelho()])}>
              + Aparelho
            </Botao>
          </div>
        )}
      </fieldset>

      <Campo name="observacao" rotulo="Observação" opcional value={observacao} onChange={(e) => setObservacao(e.target.value)} />

      <div className="rodape-acao flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-baseline gap-3 text-tinta">
          Total: <strong className="numeros text-3xl font-extrabold tracking-tight">{formatarReais(total)}</strong>
        </p>
        <Botao type="submit" carregando={pendente} rotuloCarregando="Registrando…" className="min-h-14 px-8 text-lg">
          Registrar entrada
        </Botao>
      </div>
      <Retorno msg={msg} />
    </form>
  )
}
