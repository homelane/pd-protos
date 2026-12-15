import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Restyle your room',
  description: 'Take a photo of your room and see it in a HomeLane look, with pieces like it from the catalogue.',
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#f6f2ec' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
