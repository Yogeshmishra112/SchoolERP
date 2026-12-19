'use client'

import { createContext, useContext } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { GlassPanel } from '@/components/shared/glass-panel'
import { useMediaQuery, WIDE_QUERY } from '@/lib/use-media-query'
import { cn } from '@/lib/utils'

/**
 * A record's details: a dialog on ordinary screens, a panel beside the list from 1920 px.
 *
 * The page lays out `<DetailLayout open={…} list={…} detail={…} />`; the detail component is
 * written once with `Detail*` parts in place of the `Dialog*` ones.
 */

const PanelMode = createContext(false)

/** List on the left, the open record on the right (wide screens only). */
export function DetailLayout({ list, detail }: { list: React.ReactNode; detail: React.ReactNode }) {
  const wide = useMediaQuery(WIDE_QUERY)
  if (!wide || !detail) {
    return (
      <>
        {list}
        {detail}
      </>
    )
  }
  return (
    <div className="grid grid-cols-[minmax(0,7fr)_minmax(0,5fr)] items-start gap-4">
      <div className="min-w-0">{list}</div>
      <PanelMode.Provider value>{detail}</PanelMode.Provider>
    </div>
  )
}

export function Detail({ onClose, className, children }: { onClose: () => void; className?: string; children: React.ReactNode }) {
  const panel = useContext(PanelMode)
  if (panel) {
    return (
      <GlassPanel className="sticky top-4 flex max-h-[calc(100vh-2rem)] min-w-0 flex-col gap-4 overflow-y-auto p-4">
        <Button variant="ghost" size="icon-sm" aria-label="Close panel" className="absolute top-2 right-2" onClick={onClose}>
          <X />
        </Button>
        {children}
      </GlassPanel>
    )
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={className}>{children}</DialogContent>
    </Dialog>
  )
}

export function DetailHeader({ className, ...props }: React.ComponentProps<'div'>) {
  const panel = useContext(PanelMode)
  return panel ? <div className={cn('flex flex-col gap-2 pr-8', className)} {...props} /> : <DialogHeader className={className} {...props} />
}

export function DetailTitle({ className, ...props }: React.ComponentProps<'h2'>) {
  const panel = useContext(PanelMode)
  return panel ? <h2 className={cn('text-base leading-tight font-medium', className)} {...props} /> : <DialogTitle className={className} {...props} />
}

export function DetailDescription({ className, ...props }: React.ComponentProps<'p'>) {
  const panel = useContext(PanelMode)
  return panel ? (
    <p className={cn('text-sm text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground', className)} {...props} />
  ) : (
    <DialogDescription className={className} {...props} />
  )
}

export function DetailFooter({ className, ...props }: React.ComponentProps<'div'>) {
  const panel = useContext(PanelMode)
  return panel ? <div className={cn('flex flex-wrap justify-end gap-2 border-t border-border pt-3', className)} {...props} /> : <DialogFooter className={className} {...props} />
}
