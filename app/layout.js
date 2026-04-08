import './globals.css'

export const metadata = {
  title: 'Polytales - Audio Adventures',
  description: 'A Choose Your Own Adventure platform powered by AI and Text-to-Speech',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
