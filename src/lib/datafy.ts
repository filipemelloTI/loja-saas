import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * Recepção das listas pelo WhatsApp via Datafy (spec §11 e §13.1). O payload segue a API oficial da
 * Meta (`entry[].changes[].value.messages[]`, `metadata.phone_number_id`, `contacts[].wa_id`) e vem
 * assinado com HMAC-SHA256 no cabeçalho `x-datafy-signature-256` ("sha256=<hex>").
 *
 * Regra da POC: só mensagens de texto, de números de fornecedores cadastrados e ativos; o resto é
 * descartado sem gravar conteúdo. O robô só lê: nada aqui envia mensagem.
 */

/** Confere a assinatura do corpo cru. Sem segredo configurado, nada passa. */
export function assinaturaValida(corpo: string, cabecalho: string | null, segredo: string | undefined): boolean {
  if (!segredo || !cabecalho) return false
  const recebida = cabecalho.trim().replace(/^sha256=/i, '')
  if (!/^[0-9a-f]{64}$/i.test(recebida)) return false
  const esperada = createHmac('sha256', segredo).update(corpo, 'utf8').digest('hex')
  return timingSafeEqual(Buffer.from(esperada, 'hex'), Buffer.from(recebida.toLowerCase(), 'hex'))
}

export type MensagemRecebida = {
  phoneNumberId: string
  remetente: string
  idMensagem: string
  texto: string
}

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' ? (v as Obj) : {})
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

/** Só mensagens de texto com remetente e id; status de entrega, mídia e reações ficam de fora. */
export function extrairMensagens(payload: unknown): MensagemRecebida[] {
  const saida: MensagemRecebida[] = []
  for (const entrada of lista(obj(payload).entry)) {
    for (const mudanca of lista(obj(entrada).changes)) {
      const valor = obj(obj(mudanca).value)
      const phoneNumberId = String(obj(valor.metadata).phone_number_id ?? '')
      if (!phoneNumberId) continue
      for (const m of lista(valor.messages)) {
        const msg = obj(m)
        if (msg.type !== 'text') continue
        const texto = String(obj(msg.text).body ?? '')
        const remetente = String(msg.from ?? '').replace(/\D/g, '')
        const idMensagem = String(msg.id ?? '')
        if (!texto.trim() || !remetente || !idMensagem) continue
        saida.push({ phoneNumberId, remetente, idMensagem, texto })
      }
    }
  }
  return saida
}

/**
 * Chave de comparação de telefone (POC `codigo-filtro-fornecedor.js`): só dígitos, com 55, sem o 9
 * extra do celular — o WhatsApp às vezes manda o número sem ele.
 */
export function chaveTelefone(tel: string): string {
  let n = String(tel || '').replace(/\D/g, '')
  if (n.length === 10 || n.length === 11) n = '55' + n
  if (n.startsWith('55') && n.length === 13 && n[4] === '9') n = n.slice(0, 4) + n.slice(5)
  return n
}

/** Fornecedor ativo dono do número, ou `null` (mensagem descartada). */
export function acharFornecedor(
  remetente: string,
  fornecedores: { id: string; telefones: string[]; ativo: boolean }[],
): string | null {
  const chave = chaveTelefone(remetente)
  if (!chave) return null
  const f = fornecedores.find((x) => x.ativo && x.telefones.some((t) => chaveTelefone(t) === chave))
  return f?.id ?? null
}
