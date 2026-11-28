"use client"

import { useState, type SubmitEvent } from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { createClient } from "@/lib/supabase/client"

export function SignInForm({
  initialError,
  configured,
  testModeAllowed = false,
}: {
  initialError?: string
  configured: boolean
  testModeAllowed?: boolean
}) {
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [sent, setSent] = useState(false)
  const [resent, setResent] = useState(false)
  const [error, setError] = useState(initialError ?? null)
  const [isSending, setIsSending] = useState(false)

  async function sendLink() {
    if (!configured || !email.trim() || isSending) return
    setIsSending(true)
    setError(null)
    setResent(false)
    try {
      const supabase = createClient()
      const { error: signInError } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      })
      if (signInError) throw signInError
      if (sent) setResent(true)
      else setSent(true)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not send the sign-in link.")
    } finally {
      setIsSending(false)
    }
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    void sendLink()
  }

  function useDifferentEmail() {
    setSent(false)
    setResent(false)
    setError(null)
  }

  function enterTestMode() {
    document.cookie = "tasks-test-mode=1; Path=/; SameSite=Strict"
    router.refresh()
  }

  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <Card size="sm" className="w-full max-w-sm">
        {sent ? (
          <>
            <CardHeader>
              <CardTitle>Check your email</CardTitle>
              <CardDescription>We sent a secure sign-in link to:</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <p className="break-all text-sm font-medium" role="status">
                {email.trim()}
              </p>
              <p className="text-sm text-muted-foreground">
                Open the message and follow the link to finish signing in.
              </p>
              {resent && (
                <p className="text-sm text-muted-foreground" role="status">
                  A new sign-in link was sent.
                </p>
              )}
              {error && (
                <p className="text-sm text-destructive" role="alert">
                  {error}
                </p>
              )}
              <div className="flex flex-col gap-2">
                <Button
                  type="button"
                  className="w-full"
                  disabled={!configured || isSending}
                  onClick={() => void sendLink()}
                >
                  {isSending ? "Sending link…" : "Resend sign-in link"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={isSending}
                  onClick={useDifferentEmail}
                >
                  Use a different email
                </Button>
              </div>
            </CardContent>
          </>
        ) : (
          <>
            <CardHeader>
              <CardTitle>Sign in to Tasks</CardTitle>
              <CardDescription>We’ll email you a secure sign-in link.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <form onSubmit={handleSubmit} className="flex flex-col gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-muted-foreground">Email</span>
                  <Input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@example.com"
                    required
                  />
                </label>
                <Button
                  type="submit"
                  className="w-full"
                  disabled={!configured || !email.trim() || isSending}
                >
                  {isSending ? "Sending link…" : "Email me a sign-in link"}
                </Button>
              </form>

              {!configured && (
                <p className="text-sm text-muted-foreground" role="status">
                  Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to
                  .env.local, then restart the app.
                </p>
              )}
              {error && (
                <div className="flex flex-col gap-2" role="alert">
                  <p className="text-sm text-destructive">{error}</p>
                  {configured && email.trim() && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void sendLink()}
                    >
                      Try again
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </>
        )}
        {testModeAllowed && (
          <CardContent>
            <Button type="button" variant="outline" className="w-full" onClick={enterTestMode}>
              Enter local test mode
            </Button>
          </CardContent>
        )}
      </Card>
    </main>
  )
}
