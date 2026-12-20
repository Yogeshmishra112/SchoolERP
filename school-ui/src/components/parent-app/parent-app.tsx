'use client'

import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff, GraduationCap, KeyRound, LogOut, Phone } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { GlassPanel } from '@/components/shared/glass-panel'
import { InstallAppBanner } from '@/components/layout/install-app-banner'
import { ApiError, errorMessage } from '@/lib/api/client'
import { parentApi, parentLogoUrl, parentRefresh, type ParentBrand, type ParentMe } from '@/lib/api/parent-app'

/** The school's logo, or its Short Name on the brand colour when it has none. */
function SchoolMark({ brand, size = 56 }: { brand: Pick<ParentBrand, 'code' | 'shortName' | 'hasLogo'>; size?: number }) {
  if (brand.hasLogo)
    // eslint-disable-next-line @next/next/no-img-element -- small logo served by the API
    return <img src={parentLogoUrl(brand.code)} alt="" width={size} height={size} className="shrink-0 rounded-xl border bg-white object-contain p-1" style={{ width: size, height: size }} />
  return (
    <span className="flex shrink-0 items-center justify-center rounded-xl bg-blue-800 font-bold text-white" style={{ width: size, height: size, fontSize: size * (brand.shortName.length <= 3 ? 0.34 : 0.24) }}>
      {brand.shortName.slice(0, 6)}
    </span>
  )
}

function PasswordInput({ id, value, onChange, autoComplete }: { id: string; value: string; onChange: (v: string) => void; autoComplete: string }) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <Input id={id} type={show ? 'text' : 'password'} autoComplete={autoComplete} value={value} onChange={(e) => onChange(e.target.value)} className="h-11 pr-10 text-base" />
      <button type="button" aria-label={show ? 'Hide password' : 'Show password'} className="absolute top-1/2 right-2 -translate-y-1/2 p-1 text-muted-foreground" onClick={() => setShow((s) => !s)}>
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  )
}

function SignIn({ brand, onSignedIn }: { brand: ParentBrand; onSignedIn: (typedPassword: string) => void }) {
  const [mobile, setMobile] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!mobile.trim() || !password) return setError('Enter your mobile number and password.')
    setBusy(true)
    setError(null)
    try {
      await parentApi.login(brand.code, mobile.trim(), password)
      onSignedIn(password)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="mobile">Mobile number</Label>
        <Input id="mobile" type="tel" inputMode="numeric" autoComplete="tel" placeholder="10-digit mobile number" value={mobile} onChange={(e) => setMobile(e.target.value)} className="h-11 text-base" />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="password">Password</Label>
        <PasswordInput id="password" value={password} onChange={setPassword} autoComplete="current-password" />
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Button type="submit" size="lg" className="h-11" disabled={busy}>
        {busy ? 'Signing in…' : 'Sign in'}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        Use the mobile number registered with the school and the password from the school office. Forgot it? Ask the office for a new one.
      </p>
    </form>
  )
}

function SetPassword({ code, first, initialCurrent, onDone, onCancel }: { code: string; first: boolean; initialCurrent: string; onDone: () => void; onCancel?: () => void }) {
  const [current, setCurrent] = useState(initialCurrent)
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const problem = next && (next.length < 8 || !/[A-Za-z]/.test(next) || !/\d/.test(next)) ? 'At least 8 characters, with a letter and a number.' : again && again !== next ? 'The two passwords do not match.' : null
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (problem || !next || !current) return
    setBusy(true)
    setError(null)
    try {
      await parentApi.changePassword(code, current, next)
      toast.success('Your password is set')
      onDone()
    } catch (err) {
      setError(err instanceof ApiError ? (err.field('newPassword') ?? err.message) : errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold">{first ? 'Set your own password' : 'Change password'}</h2>
        <p className="text-sm text-muted-foreground">{first ? 'The password from the school works only once. Choose your own to continue.' : 'Your other phones will need to sign in again.'}</p>
      </div>
      {!initialCurrent ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="current">Current password</Label>
          <PasswordInput id="current" value={current} onChange={setCurrent} autoComplete="current-password" />
        </div>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="new">New password</Label>
        <PasswordInput id="new" value={next} onChange={setNext} autoComplete="new-password" />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="again">Type it again</Label>
        <PasswordInput id="again" value={again} onChange={setAgain} autoComplete="new-password" />
      </div>
      {problem || error ? <p className="text-sm text-destructive">{problem ?? error}</p> : null}
      <Button type="submit" size="lg" className="h-11" disabled={busy || !!problem || !next || !again}>
        {busy ? 'Saving…' : 'Save password'}
      </Button>
      {onCancel ? (
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      ) : null}
    </form>
  )
}

function Home({ me, onChangePassword, onSignOut }: { me: ParentMe; onChangePassword: () => void; onSignOut: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-sm text-muted-foreground">Namaste,</p>
        <h2 className="text-xl font-semibold">{me.parent.name}</h2>
      </div>
      <div className="flex flex-col gap-3">
        <p className="text-sm font-medium">{me.children.length === 1 ? 'Your child' : `Your children (${me.children.length})`}</p>
        {me.children.length ? (
          me.children.map((c) => (
            <GlassPanel key={c.id} className="flex items-center gap-3 p-4">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <GraduationCap className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="truncate font-semibold">{c.name}</p>
                <p className="text-sm text-muted-foreground">
                  {c.classLabel ? `Class ${c.classLabel} ${c.section ?? ''}` : 'Class not set for this year'}
                  {c.rollNo ? ` · Roll ${c.rollNo}` : ''}
                </p>
                <p className="text-xs text-muted-foreground">Admission no. {c.admissionNo}</p>
              </div>
            </GlassPanel>
          ))
        ) : (
          <GlassPanel className="p-4 text-sm text-muted-foreground">No child is linked to {me.parent.mobile} yet. Please contact the school office.</GlassPanel>
        )}
      </div>
      <p className="rounded-lg bg-muted/60 p-3 text-sm text-muted-foreground">Attendance, homework, fees and results will appear here soon.</p>
      {me.school.phone ? (
        <a href={`tel:${me.school.phone}`} className="flex items-center gap-2 text-sm text-primary">
          <Phone className="size-4" /> Call the school office: {me.school.phone}
        </a>
      ) : null}
      <div className="flex flex-wrap gap-2 border-t pt-4">
        <Button variant="outline" onClick={onChangePassword}>
          <KeyRound /> Change password
        </Button>
        <Button variant="ghost" onClick={onSignOut}>
          <LogOut /> Sign out
        </Button>
      </div>
    </div>
  )
}

type Stage = 'checking' | 'signed-out' | 'signed-in' | 'change-password'

/** One school's parent app (/p/<code>): sign in, set your own password, then the family's home. */
export function ParentApp({ code }: { code: string }) {
  const qc = useQueryClient()
  const [stage, setStage] = useState<Stage>('checking')
  const [typed, setTyped] = useState('')
  const [insideOtherApp, setInsideOtherApp] = useState(false)
  const brand = useQuery({ queryKey: ['parent-app', code, 'brand'], queryFn: () => parentApi.brand(code), retry: false, meta: { inlineError: true } })
  const me = useQuery({ queryKey: ['parent-app', code, 'me'], queryFn: () => parentApi.me(code), enabled: stage === 'signed-in' || stage === 'change-password', retry: false, meta: { inlineError: true } })

  // Opened full screen but not from this school's own icon: it is running inside the staff app (School AI), which
  // covers the whole site. The install card then explains how to install this one separately.
  useEffect(() => {
    const key = `parent-app-installed:${code}`
    const url = new URL(window.location.href)
    if (url.searchParams.get('app') === '1') {
      try {
        localStorage.setItem(key, '1')
      } catch {
        // Private mode: nothing to remember.
      }
      url.searchParams.delete('app')
      window.history.replaceState(null, '', url.pathname + url.search)
    }
    const standalone = window.matchMedia('(display-mode: standalone)').matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
    let ours = false
    try {
      ours = localStorage.getItem(key) === '1'
    } catch {
      ours = false
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once after load
    setInsideOtherApp(standalone && !ours)
  }, [code])

  // A saved sign-in on this phone (refresh cookie) opens the app without asking again.
  useEffect(() => {
    let live = true
    parentRefresh(code)
      .then((ok) => live && setStage(ok ? 'signed-in' : 'signed-out'))
      .catch(() => live && setStage('signed-out'))
    return () => {
      live = false
    }
  }, [code])

  // A blocked or ended sign-in sends the parent back to the sign-in form.
  useEffect(() => {
    if (me.error instanceof ApiError && me.error.status === 401) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- react to the server ending the sign-in
      setStage('signed-out')
    }
  }, [me.error])

  const signOut = async () => {
    await parentApi.logout(code).catch(() => undefined)
    qc.removeQueries({ queryKey: ['parent-app', code, 'me'] })
    setTyped('')
    setStage('signed-out')
  }

  if (brand.isError) {
    return (
      <Shell>
        <div className="py-10 text-center">
          <h1 className="text-lg font-semibold">This parent app is not available</h1>
          <p className="mt-1 text-sm text-muted-foreground">Check the link from the school, or contact the school office.</p>
        </div>
      </Shell>
    )
  }
  if (!brand.data || stage === 'checking' || ((stage === 'signed-in' || stage === 'change-password') && !me.data && !me.error)) {
    return (
      <Shell>
        <Skeleton className="mx-auto size-14 rounded-xl" />
        <Skeleton className="mx-auto mt-3 h-5 w-48" />
        <Skeleton className="mt-6 h-40" />
      </Shell>
    )
  }

  const b = brand.data
  const mustChange = me.data?.parent.mustChangePassword
  return (
    <Shell>
      <header className="flex items-center gap-3">
        <SchoolMark brand={b} size={48} />
        <div className="min-w-0">
          <h1 className="truncate text-lg leading-tight font-semibold">{b.name}</h1>
          <p className="text-xs text-muted-foreground">Parent app{b.city ? ` · ${b.city}` : ''}</p>
        </div>
      </header>
      <div className="mt-6">
        {stage === 'signed-out' || me.error ? (
          <SignIn
            brand={b}
            onSignedIn={(pw) => {
              setTyped(pw)
              void qc.invalidateQueries({ queryKey: ['parent-app', code, 'me'] })
              setStage('signed-in')
            }}
          />
        ) : mustChange || stage === 'change-password' ? (
          <SetPassword
            code={code}
            first={!!mustChange}
            initialCurrent={mustChange ? typed : ''}
            onDone={() => {
              setTyped('')
              void qc.invalidateQueries({ queryKey: ['parent-app', code, 'me'] })
              setStage('signed-in')
            }}
            onCancel={mustChange ? undefined : () => setStage('signed-in')}
          />
        ) : me.data ? (
          <Home me={me.data} onChangePassword={() => setStage('change-password')} onSignOut={() => void signOut()} />
        ) : null}
      </div>
      <InstallAppBanner parentApp insideOtherApp={insideOtherApp} link={typeof window === 'undefined' ? undefined : `${window.location.origin}/p/${code}`} appName={b.shortName} icon={`/p/${code}/app-icon?size=192`} snoozeKey={`parent-app-install-snoozed-until:${code}`} />
    </Shell>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col px-4 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-28">
      <GlassPanel strong className="p-5">
        {children}
      </GlassPanel>
      <a href="https://ribhavawebsite1.vercel.app" target="_blank" rel="noreferrer" className="mt-5 flex flex-col items-center gap-1.5 text-xs text-muted-foreground">
        <span>Powered by</span>
        {/* eslint-disable-next-line @next/next/no-img-element -- small static logo */}
        <img src="/ribhava-logo.png" alt="Ribhava Software Technologies Pvt. Ltd." width={775} height={136} className="h-9 w-auto rounded-xl bg-white px-3 py-1.5 object-contain shadow-sm ring-1 ring-black/5" decoding="async" />
        <span className="sr-only">Ribhava Software Technologies</span>
      </a>
    </main>
  )
}
