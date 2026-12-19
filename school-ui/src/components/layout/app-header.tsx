'use client'

import Link from 'next/link'
import { toast } from 'sonner'
import { CalendarRange, Check, ChevronDown, Headset, IndianRupee, LifeBuoy, Menu, MessageCircle, School as SchoolIcon, Settings } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { GlobalSearch } from '@/components/layout/global-search'
import { ThemeToggle } from '@/components/shared/theme-toggle'
import { useAuth } from '@/lib/auth/auth-context'

function HeaderIcon({ label, onClick, href, children }: { label: string; onClick?: () => void; href?: string; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          href ? (
            <Button variant="ghost" size="icon" aria-label={label} render={<Link href={href} />} nativeButton={false} />
          ) : (
            <Button variant="ghost" size="icon" aria-label={label} onClick={onClick} />
          )
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

export function AppHeader({ onMenuClick, variant = 'school' }: { onMenuClick: () => void; variant?: 'school' | 'platform' }) {
  const { school, session, setSession } = useAuth()
  if (variant === 'platform') return <PlatformHeader onMenuClick={onMenuClick} />

  return (
    <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border/60 bg-background/55 px-3 backdrop-blur-2xl sm:px-4">
      <Button variant="ghost" size="icon" className="lg:hidden" onClick={onMenuClick} aria-label="Open navigation">
        <Menu className="size-5" />
      </Button>

      <div className="flex min-w-0 flex-1 items-center">
        <GlobalSearch />
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button variant="outline" size="sm" className="h-8 rounded-lg" aria-label="Academic session" />}
          >
            <CalendarRange className="size-3.5" />
            <span className="hidden sm:inline">{session}</span>
            <ChevronDown className="size-3.5 text-muted-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Academic session</DropdownMenuLabel>
              {school?.sessions.map((s) => (
                <DropdownMenuItem
                  key={s}
                  onClick={() => {
                    setSession(s)
                    toast.success(`Switched to session ${s}`)
                  }}
                >
                  <span className="flex-1">{s}</span>
                  {s === school.activeSession ? <span className="text-[10px] text-success">Active</span> : null}
                  {s === session ? <Check className="text-primary" /> : null}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        {school?.subscription === 'expired' ? (
          <Link
            href="/school-management/bills-usage"
            className="hidden items-center rounded-lg bg-destructive/10 px-2 py-1 text-xs font-medium text-destructive md:inline-flex"
          >
            Subscription expired
          </Link>
        ) : null}

        <HeaderIcon label="Payment" onClick={() => toast.info('The payment screen is not specified yet.')}>
          <IndianRupee className="size-4" />
        </HeaderIcon>
        <HeaderIcon label="Tickets — raise or track a ticket" href="/tickets">
          <LifeBuoy className="size-4" />
        </HeaderIcon>

        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Support" />}>
            <Headset className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem render={<Link href="/tickets" />}>
              <LifeBuoy />
              Need help? Raise a ticket
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => toast.info('Live chat is not connected in the demo.')}>
              <MessageCircle />
              Live chat
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <HeaderIcon label="Settings" href="/settings">
          <Settings className="size-4" />
        </HeaderIcon>
        <ThemeToggle />
      </div>
    </header>
  )
}

/** Super admin header: no session picker, billing chip or school support — just the vendor's own tools. */
function PlatformHeader({ onMenuClick }: { onMenuClick: () => void }) {
  return (
    <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border/60 bg-background/55 px-3 backdrop-blur-2xl sm:px-4">
      <Button variant="ghost" size="icon" className="lg:hidden" onClick={onMenuClick} aria-label="Open navigation">
        <Menu className="size-5" />
      </Button>
      <div className="flex min-w-0 flex-1 items-center gap-2 text-sm">
        <span className="font-semibold">School AI Platform</span>
        <span className="hidden text-muted-foreground sm:inline">· schools, subscriptions and support</span>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <HeaderIcon label="Register a school" href="/super-admin/schools/new">
          <SchoolIcon className="size-4" />
        </HeaderIcon>
        <HeaderIcon label="Ticket inbox" href="/super-admin/tickets">
          <LifeBuoy className="size-4" />
        </HeaderIcon>
        <HeaderIcon label="Settings" href="/super-admin/settings">
          <Settings className="size-4" />
        </HeaderIcon>
        <ThemeToggle />
      </div>
    </header>
  )
}
