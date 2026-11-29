import { NextResponse, type NextRequest } from 'next/server'
import { acharFornecedor, assinaturaValida, extrairMensagens } from '@/lib/datafy'
import { lerLista } from '@/lib/listas/parser'
import { criarClienteAdmin } from '@/lib/supabase/admin'

/**
 * Webhook da Datafy. Público (sem sessão), mas só aceita corpo assinado com DATAFY_WEBHOOK_SECRET.
 * Mensagem que não é de fornecedor cadastrado e ativo da loja é descartada sem gravar nada — nem em
 * log. O robô só lê: esta rota nunca envia mensagem.
 */

/** Verificação do webhook (padrão da Meta): devolve o `hub.challenge` quando o token confere. */
export function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams
  const token = process.env.DATAFY_VERIFY_TOKEN
  if (token && p.get('hub.mode') === 'subscribe' && p.get('hub.verify_token') === token) {
    return new NextResponse(p.get('hub.challenge') ?? '', { status: 200 })
  }
  return new NextResponse('Proibido', { status: 403 })
}

export async function POST(request: NextRequest) {
  const corpo = await request.text()
  if (!assinaturaValida(corpo, request.headers.get('x-datafy-signature-256'), process.env.DATAFY_WEBHOOK_SECRET)) {
    return new NextResponse('Assinatura inválida', { status: 401 })
  }

  let payload: unknown
  try {
    payload = JSON.parse(corpo)
  } catch {
    return NextResponse.json({ ok: true, gravadas: 0 })
  }

  const mensagens = extrairMensagens(payload)
  if (!mensagens.length) return NextResponse.json({ ok: true, gravadas: 0 })

  const admin = criarClienteAdmin()
  let gravadas = 0
  const lojas = new Map<string, { id: string; fornecedores: { id: string; telefones: string[]; ativo: boolean }[] } | null>()

  for (const m of mensagens) {
    if (!lojas.has(m.phoneNumberId)) {
      const { data: loja } = await admin.from('lojas').select('id').eq('datafy_phone_number_id', m.phoneNumberId).maybeSingle()
      if (!loja) {
        lojas.set(m.phoneNumberId, null)
      } else {
        const { data: fs } = await admin.from('fornecedores').select('id, telefones, ativo').eq('loja_id', loja.id).eq('ativo', true)
        lojas.set(m.phoneNumberId, { id: loja.id as string, fornecedores: (fs ?? []) as { id: string; telefones: string[]; ativo: boolean }[] })
      }
    }
    const loja = lojas.get(m.phoneNumberId)
    if (!loja) continue
    const fornecedorId = acharFornecedor(m.remetente, loja.fornecedores)
    if (!fornecedorId) continue // não é fornecedor: descarta sem gravar

    const { itens, erros } = lerLista(m.texto)
    const { data, error } = await admin.rpc('registrar_lista_recebida', {
      p_loja: loja.id,
      p_fornecedor: fornecedorId,
      p_texto: m.texto.slice(0, 50_000),
      p_itens: itens.map((i) => ({
        modelo_texto: i.modeloTexto,
        cor: i.cor,
        preco: i.preco,
        regiao: i.regiao,
        condicao: i.condicao,
        bateria: i.bateria,
        categoria: i.categoria,
        texto_original: i.textoOriginal.slice(0, 2000),
      })),
      p_erros: erros,
      p_id_mensagem: m.idMensagem,
    })
    if (error) console.error('datafy: falha ao gravar lista', { code: error.code })
    else if (data) gravadas++
  }

  // Sempre 200 para mensagem válida (mesmo descartada), para a Datafy não reenviar.
  return NextResponse.json({ ok: true, gravadas })
}
