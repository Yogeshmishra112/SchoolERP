'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Building2, KeyRound, LogOut, MapPin, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ThemeToggle } from '@/components/shared/theme-toggle'
import { StatusBadge } from '@/components/shared/status-badge'
import { AuthGate } from '@/components/layout/auth-gate'
import { useAuth } from '@/lib/auth/auth-context'

export default function SchoolsPage() {
  return (
    <AuthGate requireSchool={false}>
      <SelectInstitute />
    </AuthGate>
  )
}

function SelectInstitute() {
  const router = useRouter()
  const { user, schools, selectSchool, logout } = useAuth()
  const [dialog, setDialog] = useState<'apply' | 'join' | null>(null)
  const [value, setValue] = useState('')

  return (
    <div className="mx-auto flex min-h-svh w-full max-w-4xl flex-col gap-6 p-4 sm:p-8">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Select institute</h1>
          <p className="text-sm text-muted-foreground">Signed in as {user?.login}. Choose a school to open.</p>
        </div>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Button
            variant="ghost"
            size="sm"
            onClick={async () => {
              await logout()
              router.replace('/login')
            }}
          >
            <LogOut />
            Sign out
          </Button>
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        {schools.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={async () => {
              const res = await selectSchool(s.id)
              if (res.ok) router.push(res.home ?? '/dashboard')
              else toast.error(res.error ?? 'Could not open this school')
            }}
            className="group glass-panel flex flex-col gap-4 p-5 text-left transition-shadow hover:ring-2 hover:ring-primary/30"
          >
            <div className="flex items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Building2 className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{s.name}</p>
                <p className="mt-0.5 flex items-start gap-1 text-xs text-muted-foreground">
                  <MapPin className="mt-0.5 size-3 shrink-0" />
                  {s.address}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone="primary">{s.role}</StatusBadge>
              <StatusBadge tone="neutral">Session {s.activeSession}</StatusBadge>
              {s.subscription === 'expired' ? <StatusBadge tone="danger">Subscription expired</StatusBadge> : null}
              {s.status === 'suspended' ? <StatusBadge tone="danger">Suspended</StatusBadge> : null}
              <ArrowRight className="ml-auto size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
            </div>
          </button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Button variant="outline" className="h-11 justify-start rounded-xl" onClick={() => setDialog('apply')}>
          <Plus />
          Apply to another institute
        </Button>
        <Button variant="outline" className="h-11 justify-start rounded-xl" onClick={() => setDialog('join')}>
          <KeyRound />
          Join with an invitation code
        </Button>
      </div>

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialog === 'join' ? 'Join with an invitation code' : 'Apply to another institute'}</DialogTitle>
            <DialogDescription>
              {dialog === 'join'
                ? 'Enter the code the school administrator shared with you.'
                : 'Search the institute by name. The school approves your request.'}
            </DialogDescription>
          </DialogHeader>
          <Input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={dialog === 'join' ? 'Invitation code' : 'Institute name'}
          />
          <DialogFooter>
            <Button
              onClick={() => {
                toast.success(dialog === 'join' ? 'Invitation submitted (demo)' : 'Request sent (demo)')
                setValue('')
                setDialog(null)
              }}
              disabled={!value.trim()}
            >
              {dialog === 'join' ? 'Join' : 'Send request'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
