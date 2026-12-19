import Link from 'next/link'
import { cn } from '@/lib/utils'

/** Ribhava logo at the top of the sidebar (white pill so it reads in dark mode too). */
export function SidebarBrand({ collapsed = false, href = "/dashboard" }: { collapsed?: boolean; href?: string }) {
  if (collapsed) return null
  return (
    <Link
      href={href}
      aria-label="Ribhava Software Technologies — home"
      className={cn('flex h-11 items-center justify-center rounded-xl bg-white px-3 shadow-sm ring-1 ring-black/5')}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/ribhava-logo.png" alt="Ribhava Software Technologies Pvt. Ltd." width={775} height={136} className="h-7 w-auto max-w-full object-contain" decoding="async" />
    </Link>
  )
}
