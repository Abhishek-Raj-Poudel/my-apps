"use client"

import { useRouter } from "next/navigation"
import { Logout01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/components/ui/button"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { createClient } from "@/lib/supabase/client"

function useSignOut() {
  const router = useRouter()

  return async function signOut() {
    await createClient().auth.signOut()
    router.refresh()
  }
}

export function SignOutButton() {
  const signOut = useSignOut()

  return (
    <Button type="button" size="sm" variant="outline" onClick={() => void signOut()}>
      Sign out
    </Button>
  )
}

export function SignOutMenuItem() {
  const signOut = useSignOut()

  return (
    <DropdownMenuItem onClick={() => void signOut()}>
      <HugeiconsIcon icon={Logout01Icon} aria-hidden="true" />
      Sign out
    </DropdownMenuItem>
  )
}
