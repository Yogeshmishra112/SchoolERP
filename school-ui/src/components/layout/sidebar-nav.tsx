'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuth } from '@/lib/auth/auth-context'
import type { NavGroup, NavSection } from '@/lib/navigation'

function isPathMatch(pathname: string, href: string, exact = false): boolean {
  return pathname === href || (!exact && pathname.startsWith(href + '/'))
}

function isGroupActive(group: NavGroup, pathname: string): boolean {
  if (group.href) return isPathMatch(pathname, group.href, group.exact)
  return group.items?.some((i) => isPathMatch(pathname, i.href, i.exact)) ?? false
}

export function SidebarNav({
  sections,
  collapsed = false,
  onNavigate,
}: {
  sections: NavSection[]
  collapsed?: boolean
  onNavigate?: () => void
}) {
  const pathname = usePathname()
  const { hasPermission } = useAuth()

  const visible = sections
    .map((section) => ({
      ...section,
      groups: section.groups
        .map((group) => {
          if (group.href) return hasPermission(group.permission) ? group : null
          const items = group.items?.filter((i) => hasPermission(i.permission)) ?? []
          return items.length ? { ...group, items } : null
        })
        .filter((g): g is NavGroup => g !== null),
    }))
    .filter((s) => s.groups.length > 0)

  return (
    <nav className="flex flex-col gap-3 px-3 py-2">
      {visible.map((section) => (
        <div key={section.title} className="flex flex-col gap-0.5">
          {collapsed ? (
            <div className="mx-auto my-1 h-px w-6 bg-sidebar-border" />
          ) : (
            <p className="px-2.5 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground/80 uppercase">
              {section.title}
            </p>
          )}
          {section.groups.map((group) => (
            <NavGroupItem
              key={group.title + section.title}
              group={group}
              pathname={pathname}
              collapsed={collapsed}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      ))}
    </nav>
  )
}

function NavGroupItem({
  group,
  pathname,
  collapsed,
  onNavigate,
}: {
  group: NavGroup
  pathname: string
  collapsed: boolean
  onNavigate?: () => void
}) {
  const active = isGroupActive(group, pathname)
  // Open state follows the route unless the user toggled it on this route.
  const [toggled, setToggled] = useState<{ path: string; open: boolean } | null>(null)
  const open = toggled && toggled.path === pathname ? toggled.open : active
  const Icon = group.icon
  const firstHref = group.href ?? group.items?.[0]?.href ?? '/dashboard'

  if (group.href || collapsed) {
    return (
      <Link
        href={collapsed ? firstHref : group.href!}
        onClick={onNavigate}
        title={collapsed ? group.title : undefined}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium transition-all',
          collapsed && 'justify-center px-0',
          active
            ? 'bg-sidebar-accent text-sidebar-accent-foreground shadow-sm'
            : 'text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground',
        )}
      >
        <Icon className="size-4 shrink-0" />
        {collapsed ? <span className="sr-only">{group.title}</span> : group.title}
      </Link>
    )
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setToggled({ path: pathname, open: !open })}
        className={cn(
          'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium transition-colors',
          active ? 'text-sidebar-foreground' : 'text-sidebar-foreground/75 hover:bg-sidebar-accent/60',
        )}
        aria-expanded={open}
      >
        <Icon className={cn('size-4 shrink-0', active && 'text-primary')} />
        <span className="flex-1 text-left">{group.title}</span>
        <ChevronRight className={cn('size-3.5 text-muted-foreground transition-transform', open && 'rotate-90')} />
      </button>
      {open ? (
        <div className="mt-0.5 ml-[1.15rem] flex flex-col gap-0.5 border-l border-sidebar-border pl-3">
          {group.items?.map((item, _i, items) => {
            // When sibling links nest (/schools and /schools/new), only the longest match lights up.
            const itemActive =
              isPathMatch(pathname, item.href, item.exact) &&
              !items.some((o) => o.href.length > item.href.length && isPathMatch(pathname, o.href, o.exact))
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={itemActive ? 'page' : undefined}
                className={cn(
                  'rounded-lg px-2.5 py-1.5 text-sm transition-colors',
                  itemActive
                    ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground'
                    : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground',
                )}
              >
                {item.title}
              </Link>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
