import type { Metadata } from "next"
import "./globals.css"

export const metadata: Metadata = {
  title: "Habits",
  applicationName: "Habits",
  description: "Track your habits and build consistency over time.",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-background font-sans antialiased">{children}</body>
    </html>
  )
}
