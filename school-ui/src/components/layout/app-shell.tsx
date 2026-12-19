'use client'

import { useState } from 'react'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { SchoolSwitcher } from '@/components/layout/school-switcher'
import { SidebarBrand } from '@/components/layout/sidebar-brand'
import { SidebarNav } from '@/components/layout/sidebar-nav'
import { SidebarFooter } from '@/components/layout/sidebar-footer'
import { AppHeader } from '@/components/layout/app-header'
import { BillingBanner } from '@/components/layout/billing-banner'
import { schoolNavigation, superAdminNavigation } from '@/lib/navigation'
import { PlatformBadge } from '@/components/layout/platform-badge'
import { IS_DEMO } from '@/lib/demo'
import { cn } from '@/lib/utils'

export function AppShell({ children, variant = 'school' }: { children: React.ReactNode; variant?: 'school' | 'platform' }) {
  const platform = variant === 'platform'
  const nav = platform ? superAdminNavigation : schoolNavigation
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)

  return (
    <div className="flex min-h-svh">
      <aside
        className={cn(
          'no-print fixed inset-y-0 left-0 z-40 hidden h-svh flex-col overflow-hidden border-r border-sidebar-border bg-sidebar/80 text-sidebar-foreground backdrop-blur-2xl transition-[width] duration-200 lg:flex',
          collapsed ? 'w-[4.5rem]' : 'w-64',
        )}
      >
        <div className="flex shrink-0 flex-col gap-2 p-2">
          <SidebarBrand collapsed={collapsed} href={platform ? "/super-admin" : "/dashboard"} />
          {platform ? <PlatformBadge collapsed={collapsed} /> : <SchoolSwitcher collapsed={collapsed} />}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain scrollbar-thin">
          <SidebarNav sections={nav} collapsed={collapsed} />
        </div>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="mx-2 mb-1 flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-sidebar-accent/60"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <PanelLeftOpen className="mx-auto size-4" /> : <PanelLeftClose className="size-4" />}
          {collapsed ? null : 'Collapse'}
        </button>
        <div className="shrink-0">
          <SidebarFooter collapsed={collapsed} />
        </div>
      </aside>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          className="flex h-svh w-72 flex-col gap-0 overflow-hidden border-sidebar-border bg-sidebar/95 p-0 text-sidebar-foreground backdrop-blur-2xl"
        >
          <SheetHeader className="shrink-0 gap-2 space-y-0 p-2">
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            <SidebarBrand href={platform ? "/super-admin" : "/dashboard"} />
            {platform ? <PlatformBadge /> : <SchoolSwitcher />}
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <SidebarNav sections={nav} onNavigate={() => setMobileOpen(false)} />
          </div>
          <SidebarFooter />
        </SheetContent>
      </Sheet>

      <div className={cn('flex min-w-0 flex-1 flex-col transition-[padding] duration-200 print:!pl-0', collapsed ? 'lg:pl-[4.5rem]' : 'lg:pl-64')}>
        <AppHeader variant={variant} onMenuClick={() => setMobileOpen(true)} />
        {platform ? null : <BillingBanner />}
        {/* Full width on big monitors: lists and reports use the space; forms and print views cap themselves. */}
        <main className="flex-1 px-3 py-4 sm:px-4 sm:py-6 lg:px-6 3xl:px-8">
          <div className="page-enter w-full">{children}</div>
        </main>
        <footer className="no-print flex flex-wrap items-center justify-between gap-2 border-t border-border/50 px-6 py-3 3xl:px-8 text-xs text-muted-foreground">
          <span>{platform ? 'School AI Platform · Ribhava' : 'School AI'}{IS_DEMO ? ' · demo data' : ''}</span>
          <span className="flex gap-4">
            <span>Terms</span>
            <span>Refund Policy</span>
            <span>Privacy Policy</span>
          </span>
        </footer>
      </div>
    </div>
  )
}
