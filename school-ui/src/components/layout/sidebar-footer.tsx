'use client'

import { useRouter } from 'next/navigation'
import { ChevronsUpDown, LogOut, School, User } from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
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
import { useStaff, useStaffPhoto } from '@/lib/api/staff'
import { initials } from '@/lib/format'
import { cn } from '@/lib/utils'

export function SidebarFooter({ collapsed = false }: { collapsed?: boolean }) {
  const router = useRouter()
  const { user, school, logout, staffId } = useAuth()
  // Their own staff record (allowed without HR rights) gives the photo's version; the photo itself is cached.
  const me = useStaff(staffId)
  const photo = useStaffPhoto(staffId, me.data?.photoVersion).data

  return (
    <div className="border-t border-sidebar-border p-2">
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(
            'flex w-full items-center gap-2.5 rounded-xl p-2 text-left transition-colors hover:bg-sidebar-accent/60',
            collapsed && 'justify-center',
          )}
        >
          <Avatar className="size-8">
            {photo ? <AvatarImage src={photo} alt="" className="object-cover" /> : null}
            <AvatarFallback className="bg-primary/10 text-xs font-medium text-primary">
              {initials(user?.name)}
            </AvatarFallback>
          </Avatar>
          {collapsed ? null : (
            <>
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate text-sm font-medium">{user?.name ?? 'User'}</p>
                <p className="truncate text-xs text-muted-foreground">{user?.role === 'super_admin' ? 'Super Admin' : (school?.role ?? 'Admin')}</p>
              </div>
              <ChevronsUpDown className="size-4 text-muted-foreground" />
            </>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" side="top" className="w-56">
          <DropdownMenuGroup>
            <DropdownMenuLabel>{user?.login}</DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          {user?.role === 'super_admin' ? (
            <DropdownMenuItem onClick={() => router.push('/super-admin/settings')}>
              <User />
              Account settings
            </DropdownMenuItem>
          ) : (
            <>
              <DropdownMenuItem onClick={() => router.push(staffId ? `/hr/staff/${staffId}` : '/hr/staff-management')}>
                <User />
                My profile
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => router.push('/schools')}>
                <School />
                Switch institute
              </DropdownMenuItem>
            </>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onClick={() => {
              logout()
              router.replace('/login')
            }}
          >
            <LogOut />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
