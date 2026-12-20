'use client'

import { useRouter } from 'next/navigation'
import { Camera, Check, ChevronsUpDown, Plus, School, Ticket } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuth } from '@/lib/auth/auth-context'
import { useSchoolLogo } from '@/lib/api/school-logo'
import { cn } from '@/lib/utils'

/** Sidebar brand: the open school, its address and session (feature-notes §2). */
export function SchoolSwitcher({ collapsed = false }: { collapsed?: boolean }) {
  const router = useRouter()
  const { school, schools, session, selectSchool, hasPermission } = useAuth()
  const logo = useSchoolLogo().data

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          'flex w-full items-center gap-2.5 rounded-xl p-2 text-left transition-colors hover:bg-sidebar-accent/60',
          collapsed && 'justify-center',
        )}
        aria-label="Switch school"
      >
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- the school's own logo (object URL)
          <img src={logo} alt="" className="size-9 shrink-0 rounded-xl bg-white object-contain p-0.5 shadow-sm ring-1 ring-border/60" />
        ) : (
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <School className="size-4.5" />
          </span>
        )}
        {collapsed ? null : (
          <>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-sm font-semibold">{school?.name ?? 'School AI'}</span>
              <span className="block truncate text-[11px] text-muted-foreground">{school?.address}</span>
              <span className="mt-0.5 inline-block rounded bg-primary/10 px-1.5 text-[10px] font-semibold text-primary">
                Session {session}
              </span>
            </span>
            <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Your institutes</DropdownMenuLabel>
          {schools.map((s) => (
            <DropdownMenuItem
              key={s.id}
              onClick={() => {
                selectSchool(s.id)
                router.push('/dashboard')
              }}
            >
              {s.id === school?.id && logo ? (
                // eslint-disable-next-line @next/next/no-img-element -- the school's own logo (object URL)
                <img src={logo} alt="" className="size-5 shrink-0 rounded bg-white object-contain" />
              ) : (
                <School />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate">{s.name}</span>
                <span className="block truncate text-xs text-muted-foreground">{s.role}</span>
              </span>
              {s.id === school?.id ? <Check className="text-primary" /> : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {hasPermission('settings.manage') ? (
          <DropdownMenuItem onClick={() => router.push('/settings')}>
            <Camera />
            {logo ? 'Change school logo' : 'Add school logo'}
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onClick={() => router.push('/schools')}>
          <Plus />
          Apply to another institute
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push('/schools')}>
          <Ticket />
          Join with invitation code
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
