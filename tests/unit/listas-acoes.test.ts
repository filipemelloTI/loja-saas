import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { registrarListaCom, salvarDeParaCom, SO_DONO_FORNECEDORES } from '@/lib/listas/acoes'
import type { Dependencias } from '@/lib/os'
import type { Perfil } from '@/lib/tipos'

function falso(perfil: Perfil = 'dono', existentes: { id: string; texto: string }[] = []) {
  const cadeia: Record<string, ReturnType<typeof vi.fn>> = {}
  for (const m of ['select', 'insert', 'update', 'delete', 'eq']) cadeia[m] = vi.fn(() => cadeia)
  ;(cadeia as unknown as { then: unknown }).then = (ok: (r: unknown) => unknown) =>
    Promise.resolve({ data: existentes, error: null }).then(ok)
  const supabase = { rpc: vi.fn(async () => ({ data: 'L1', error: null })), from: vi.fn(() => cadeia) }
  const d: Dependencias = {
    membroDaSessao: vi.fn(async () => ({ lojaId: 'LJ', perfil })),
    supabase: supabase as unknown as SupabaseClient,
  }
  return { d, supabase, cadeia }
}

describe('registrar lista', () => {
  it('só o Dono, com fornecedor e texto', async () => {
    expect(await registrarListaCom(falso('atendente').d, 'F1', 'x')).toEqual({ ok: false, erro: SO_DONO_FORNECEDORES })
    expect(await registrarListaCom(falso().d, '', 'x')).toEqual({ ok: false, erro: 'Escolha o fornecedor.' })
    expect(await registrarListaCom(falso().d, 'F1', '   ')).toEqual({ ok: false, erro: 'Cole o texto da lista.' })
  })

  it('lê a lista e manda itens e erros para o banco', async () => {
    const { d, supabase } = falso()
    const r = await registrarListaCom(d, 'F1', '♻️ IPHONE 15 128GB\n◾️ PRETO R$4500\n\n📱 Algo\nsem preço 1.234?')
    expect(r).toMatchObject({ ok: true, id: 'L1', itens: 1 })
    expect(supabase.rpc).toHaveBeenCalledWith(
      'registrar_lista',
      expect.objectContaining({
        p_fornecedor: 'F1',
        p_itens: [expect.objectContaining({ modelo_texto: 'IPHONE 15 128GB', cor: 'PRETO', preco: 4500, condicao: 'Lacrado' })],
      }),
    )
  })
})

describe('DePara', () => {
  it('troca a regra existente do mesmo texto em vez de duplicar', async () => {
    const { d, cadeia } = falso('dono', [{ id: 'R1', texto: '17 PM 256' }])
    expect(await salvarDeParaCom(d, ' 17  pm 256 ', 'iPhone 17 Pro Max 256GB')).toEqual({ ok: true })
    expect(cadeia.update).toHaveBeenCalledWith({ produto: 'iPhone 17 Pro Max 256GB' })
    expect(cadeia.insert).not.toHaveBeenCalled()
  })

  it('cria regra nova na loja da sessão', async () => {
    const { d, cadeia } = falso()
    expect(await salvarDeParaCom(d, '15PM', 'iPhone 15 Pro Max')).toEqual({ ok: true })
    expect(cadeia.insert).toHaveBeenCalledWith({ loja_id: 'LJ', texto: '15PM', produto: 'iPhone 15 Pro Max' })
  })
})
