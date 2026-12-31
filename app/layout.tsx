'use client'

import { SessionProvider } from 'next-auth/react'
import MustChangePasswordGuard from '@/components/MustChangePasswordGuard'
import './globals.css'

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <head>
        <title>Tabak Law, LLC — VA &amp; SSD Intake Team Dashboard</title>
        <meta name="description" content="VA & SSD Intake Teams Performance Dashboard for Tabak Law, LLC" />
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5, viewport-fit=cover" />
        <meta name="theme-color" content="#040d1a" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <SessionProvider>
          <MustChangePasswordGuard />
          {children}
        </SessionProvider>
      </body>
    </html>
  )
}
