import type { Metadata, Viewport } from "next"
import "./globals.css"
import { cn } from "@/lib/utils"
import { TooltipProvider } from "@/components/ui/tooltip"
import { Toaster } from "sonner"
import { SwRegister } from "@/components/sw-register"

export const metadata: Metadata = {
  title: "Tasks",
  applicationName: "Tasks",
  description: "Capture and organize tasks across projects.",
  appleWebApp: {
    capable: true,
    title: "Tasks",
    statusBarStyle: "default",
  },
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#171717" },
  ],
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={cn("h-full", "antialiased", "font-sans")}
    >
      <body className="min-h-full flex flex-col">
        <TooltipProvider>
          {children}
          <Toaster position="bottom-right" />
          <SwRegister />
        </TooltipProvider>
      </body>
    </html>
  )
}
