import type { Metadata, Viewport } from 'next'
import { JetBrains_Mono, Schibsted_Grotesk } from 'next/font/google'
import { DESCRICAO_SISTEMA, NOME_SISTEMA } from '@/lib/marca'
import './globals.css'

/** Uma família só, de títulos a texto: grotesca de vitrine, firme nos números. */
const fonteTexto = Schibsted_Grotesk({
  variable: '--fonte-texto',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
})

/** Só para códigos (IMEI, nº de série). */
const fonteMono = JetBrains_Mono({
  variable: '--fonte-mono',
  subsets: ['latin'],
  weight: ['400', '500'],
})

export const metadata: Metadata = {
  title: { default: NOME_SISTEMA, template: `%s | ${NOME_SISTEMA}` },
  description: DESCRICAO_SISTEMA,
  applicationName: NOME_SISTEMA,
  appleWebApp: { capable: true, title: NOME_SISTEMA, statusBarStyle: 'default' },
  icons: {
    icon: [{ url: '/icone.svg', type: 'image/svg+xml' }],
    apple: [{ url: '/icone-180.png', sizes: '180x180' }],
  },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#16191e' },
  ],
  viewportFit: 'cover',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="pt-BR"
      className={`${fonteTexto.variable} ${fonteMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  )
}
