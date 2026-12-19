'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ApiError, api, errorMessage } from '@/lib/api/client'
import { useAuth } from '@/lib/auth/auth-context'

/** Same rule as the API: 8+ characters with an uppercase letter, a lowercase letter and a number. */
function weakness(pw: string): string | null {
  if (pw.length < 8) return 'At least 8 characters'
  if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/\d/.test(pw)) return 'Use an uppercase letter, a lowercase letter and a number'
  return null
}

/** POST /auth/change-password. The API signs every device out, so the user signs in again after. */
export function ChangePasswordForm() {
  const router = useRouter()
  const { logout } = useAuth()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const problem = !current ? 'Enter your current password' : weakness(next) ?? (next !== confirm ? 'The new passwords do not match' : next === current ? 'Choose a new password' : null)
    setError(problem)
    if (problem) return
    setSaving(true)
    try {
      await api.post('/auth/change-password', { currentPassword: current, newPassword: next })
      toast.success('Password changed. Sign in with the new password.')
      await logout()
      router.replace('/login')
    } catch (err) {
      setError(err instanceof ApiError && err.code === 'INVALID_CREDENTIALS' ? 'The current password is wrong' : errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="pw-current">Current password</Label>
        <Input id="pw-current" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="pw-new">New password</Label>
        <Input id="pw-new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        <p className="text-xs text-muted-foreground">At least 8 characters with an uppercase letter, a lowercase letter and a number.</p>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="pw-confirm">Confirm new password</Label>
        <Input id="pw-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={saving} className="self-start">
        {saving ? 'Saving…' : 'Change password'}
      </Button>
      <p className="text-xs text-muted-foreground">Changing it signs you out on every device.</p>
    </form>
  )
}
