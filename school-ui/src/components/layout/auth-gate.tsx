'use client'

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Ban, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { GlassPanel } from '@/components/shared/glass-panel'
import { useAuth } from '@/lib/auth/auth-context'

type Area = 'school' | 'picker' | 'platform'

/**
 * Who may see what:
 * - platform: only the vendor super admin (/super-admin).
 * - picker:   a signed-in school user choosing an institute (/schools).
 * - school:   a school user with a school picked. A suspended or inactive school is
 *             blocked here; an unpaid bill never is (CONTEXT.md).
 */
export function AuthGate({ children, requireSchool = true, area }: { children: React.ReactNode; requireSchool?: boolean; area?: Area }) {
  const router = useRouter()
  const pathname = usePathname()
  const { ready, user, schoolId, school, logout } = useAuth()
  const zone: Area = area ?? (requireSchool ? 'school' : 'picker')
  const isSuper = user?.role === 'super_admin'

  let target: string | null = null
  if (ready) {
    if (!user) target = '/login'
    else if (user.mustChangePassword) target = pathname === '/change-password' ? null : '/change-password'
    else if (zone === 'platform') target = isSuper ? null : '/schools'
    else if (isSuper) target = '/super-admin'
    else if (zone === 'school' && !schoolId) target = '/schools'
  }

  useEffect(() => {
    if (target) router.replace(target)
  }, [target, router])

  const allowed = ready && !target
  const blocked = allowed && zone === 'school' && !!school && (school.status === 'suspended' || school.status === 'inactive')

  // Children always render (hidden until auth is known) so prerendering and instant-navigation
  // validation can see every segment; the loader covers the screen meanwhile.
  return (
    <>
      {!allowed ? (
        <div className="flex min-h-svh items-center justify-center">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      ) : null}
      {blocked && school ? (
        <div className="flex min-h-svh items-center justify-center p-4">
          <GlassPanel strong className="flex max-w-md flex-col items-center gap-3 p-8 text-center">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
              <Ban className="size-6" />
            </div>
            <h1 className="text-lg font-semibold">
              {school.name} is {school.status === 'suspended' ? 'suspended' : 'inactive'}
            </h1>
            <p className="text-sm text-muted-foreground">
              Access to this school has been paused by School AI support. Contact Ribhava support to restore it. Your data is safe.
            </p>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => router.push('/schools')}>
                Switch institute
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  logout()
                  router.replace('/login')
                }}
              >
                Sign out
              </Button>
            </div>
          </GlassPanel>
        </div>
      ) : null}
      <div className={allowed && !blocked ? 'contents' : 'hidden'}>{children}</div>
    </>
  )
}
