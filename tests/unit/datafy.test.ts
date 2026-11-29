import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { acharFornecedor, assinaturaValida, chaveTelefone, extrairMensagens } from '@/lib/datafy'
import { destinoAposLogin } from '@/lib/destino'

const SEGREDO = 'segredo-de-teste'
const assinar = (corpo: string, segredo = SEGREDO) => 'sha256=' + createHmac('sha256', segredo).update(corpo).digest('hex')

const payload = (mensagens: unknown[], phoneNumberId = 'PNID-A') => ({
  object: 'whatsapp_business_account',
  entry: [{ changes: [{ value: { metadata: { phone_number_id: phoneNumberId }, contacts: [{ wa_id: '5511988887777' }], messages: mensagens } }] }],
})

describe('assinatura da Datafy', () => {
  it('aceita só o corpo assinado com o segredo', () => {
    const corpo = JSON.stringify(payload([]))
    expect(assinaturaValida(corpo, assinar(corpo), SEGREDO)).toBe(true)
    expect(assinaturaValida(corpo + ' ', assinar(corpo), SEGREDO)).toBe(false)
    expect(assinaturaValida(corpo, assinar(corpo, 'outro'), SEGREDO)).toBe(false)
    expect(assinaturaValida(corpo, null, SEGREDO)).toBe(false)
    expect(assinaturaValida(corpo, 'sha256=xyz', SEGREDO)).toBe(false)
  })

  it('sem segredo configurado, nada passa', () => {
    const corpo = '{}'
    expect(assinaturaValida(corpo, assinar(corpo), undefined)).toBe(false)
  })
})

describe('mensagens', () => {
  it('só texto, com remetente e id; status e mídia ficam de fora', () => {
    const m = extrairMensagens(
      payload([
        { from: '5511988887777', id: 'wamid.1', type: 'text', text: { body: '♻️ IPHONE 15\n◾️ PRETO R$4500' } },
        { from: '5511988887777', id: 'wamid.2', type: 'image', image: { id: 'x' } },
        { from: '5511988887777', id: 'wamid.3', type: 'text', text: { body: '   ' } },
      ]),
    )
    expect(m).toEqual([{ phoneNumberId: 'PNID-A', remetente: '5511988887777', idMensagem: 'wamid.1', texto: '♻️ IPHONE 15\n◾️ PRETO R$4500' }])
    expect(extrairMensagens({ entry: [{ changes: [{ value: { statuses: [{ id: 'x' }] } }] }] })).toEqual([])
    expect(extrairMensagens('lixo')).toEqual([])
  })
})

describe('fornecedor pelo telefone', () => {
  it('casa com e sem o 9 extra e com máscara; inativo não conta', () => {
    expect(chaveTelefone('(11) 98888-7777')).toBe(chaveTelefone('551188887777'))
    const fornecedores = [
      { id: 'F1', telefones: ['11988887777'], ativo: true },
      { id: 'F2', telefones: ['11977776666'], ativo: false },
    ]
    expect(acharFornecedor('551188887777', fornecedores)).toBe('F1')
    expect(acharFornecedor('5511977776666', fornecedores)).toBeNull()
    expect(acharFornecedor('5511900000000', fornecedores)).toBeNull()
  })
})

describe('rota pública', () => {
  it('o webhook não é mandado para o login', () => {
    expect(destinoAposLogin(null, '/api/datafy')).toBeNull()
    expect(destinoAposLogin(null, '/api/outra')).toBe('/login')
  })
})
