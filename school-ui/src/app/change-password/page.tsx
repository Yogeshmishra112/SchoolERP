'use client'

import { KeyRound } from 'lucide-react'
import { AuthGate } from '@/components/layout/auth-gate'
import { GlassPanel } from '@/components/shared/glass-panel'
import { ChangePasswordForm } from '@/components/settings/change-password-form'
import { useAuth } from '@/lib/auth/auth-context'

export default function ChangePasswordPage() {
  return (
    <AuthGate requireSchool={false}>
      <title>Change password · School AI</title>
      <Body />
    </AuthGate>
  )
}

function Body() {
  const { user } = useAuth()
  return (
    <div className="flex min-h-svh items-center justify-center p-4">
      <GlassPanel strong className="flex w-full max-w-md flex-col gap-4 p-6">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <KeyRound className="size-5" />
          </span>
          <div>
            <h1 className="text-lg font-semibold">{user?.mustChangePassword ? 'Set your own password' : 'Change password'}</h1>
            <p className="text-sm text-muted-foreground">
              {user?.mustChangePassword ? 'Your account was created with a first password. Choose your own before you continue.' : `Signed in as ${user?.login ?? ''}`}
            </p>
          </div>
        </div>
        <ChangePasswordForm />
      </GlassPanel>
    </div>
  )
}
