import './globals.css'

export const metadata = {
  title: 'Polytales - Audio Adventures',
  description: 'A Choose Your Own Adventure platform powered by AI and Text-to-Speech',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=VT323&family=Share+Tech+Mono&family=Outfit:wght@300;400;600;800&family=Inter:wght@400;500;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <div className="crt-overlay" aria-hidden="true" />
        {children}
      </body>
    </html>
  )
}
