import 'server-only'
import { carregarAvisosCom, type Aviso } from '@/lib/avisos'
import { carregarEstoqueCom, repor, type ItemEstoque } from '@/lib/estoque'
import { carregarResumoCom, lucroDasVendasCom, periodoDoMes, type Resumo } from '@/lib/financeiro'
import { areaLiberada, perfilEfetivo } from '@/lib/guarda'
import { contextoAtual } from '@/lib/sessao'
import { criarClienteServidor } from '@/lib/supabase/servidor'
import { escolherDestaque, formaCamera, montarVitrine, type Destaque, type FormaCamera, type NichoVitrine } from '@/lib/vitrine'
import type { Perfil } from '@/lib/tipos'

export type DadosInicio = {
  perfil: Perfil
  nomeLoja: string
  primeiroNome: string | null
  rotuloMes: string
  /** Só para o Dono com o módulo Financeiro: entrou, sobrou etc. do mês. */
  mes: Resumo | null
  /** Para quem não vê dinheiro: contagens do que está na loja agora. */
  contagens: { prontos: number; naBancada: number } | null
  estoqueLigado: boolean
  /** Pode registrar venda (botão "Vender este" na ficha da vitrine). */
  podeVender: boolean
  nichos: NichoVitrine[]
  destaque: (Destaque & { camera: FormaCamera }) | null
  acabando: ItemEstoque[]
  avisos: Aviso[]
}

/** Tudo que a tela inicial mostra, lido só do que o perfil pode ver. Nenhuma escrita. */
export async function carregarInicio(): Promise<DadosInicio | null> {
  const ctx = await contextoAtual()
  const perfil = ctx ? perfilEfetivo(ctx) : null
  if (!ctx?.loja || !perfil) return null
  const supabase = await criarClienteServidor()
  const modulos = ctx.loja.modulos
  const estoqueLigado = areaLiberada(perfil, modulos, 'estoque')
  const servicoLigado = areaLiberada(perfil, modulos, 'servico')
  const veDinheiro = perfil === 'dono' && areaLiberada(perfil, modulos, 'financeiro')
  const periodo = periodoDoMes(undefined)

  const [estoque, mes, vendas, avisos, prontos, naBancada] = await Promise.all([
    estoqueLigado ? carregarEstoqueCom(supabase, perfil) : Promise.resolve({ itens: [], aparelhos: [] }),
    veDinheiro ? carregarResumoCom(supabase, periodo) : Promise.resolve(null),
    veDinheiro ? lucroDasVendasCom(supabase, periodo) : Promise.resolve(null),
    carregarAvisosCom(supabase, perfil, modulos),
    !veDinheiro && servicoLigado
      ? supabase.from('ordens_servico').select('id', { count: 'exact', head: true }).eq('status', 'pronto')
      : Promise.resolve({ count: 0 }),
    !veDinheiro && servicoLigado
      ? supabase.from('ordens_servico').select('id', { count: 'exact', head: true }).not('status', 'in', '(entregue,devolvido,recusado)')
      : Promise.resolve({ count: 0 }),
  ])

  const nichos = montarVitrine(estoque.aparelhos)
  const destaque = escolherDestaque(nichos, vendas?.modelos ?? null)

  return {
    perfil,
    nomeLoja: ctx.loja.nome,
    primeiroNome: ctx.membro?.nome.split(' ')[0] ?? null,
    rotuloMes: periodo.rotulo,
    mes,
    contagens: veDinheiro ? null : { prontos: prontos.count ?? 0, naBancada: naBancada.count ?? 0 },
    estoqueLigado,
    podeVender: areaLiberada(perfil, modulos, 'vendas') && !ctx.emSuporte,
    nichos,
    destaque: destaque && { ...destaque, camera: formaCamera(destaque.marca) },
    acabando: estoque.itens.filter(repor).sort((a, b) => a.quantidade / a.estoqueMinimo - b.quantidade / b.estoqueMinimo),
    avisos,
  }
}
