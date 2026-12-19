'use client'

import { useState } from 'react'
import { Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { NativeSelect } from '@/components/shared/native-select'
import { TicketStatusBadge } from '@/components/platform/shared'
import { formatDate } from '@/lib/format'
import { toast } from 'sonner'
import { replyTicket, setTicketStatus, type Ticket, type TicketStatus } from '@/lib/platform/store'
import { cn } from '@/lib/utils'
import { errorMessage } from '@/lib/api/client'

const STATUSES: TicketStatus[] = ['Open', 'In Progress', 'Resolved']

/** One ticket's conversation. `side` decides whose bubbles sit on the right and who may change status. */
export function TicketThread({ ticket, side, schoolName }: { ticket: Ticket; side: 'school' | 'vendor'; author: string; schoolName?: string }) {
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)

  async function send() {
    const body = text.trim()
    if (!body) return
    setSending(true)
    // A school replying to a resolved ticket reopens it; a vendor reply moves Open to In Progress.
    const next: TicketStatus | undefined =
      side === 'school' && ticket.status === 'Resolved' ? 'Open' : side === 'vendor' && ticket.status === 'Open' ? 'In Progress' : undefined
    try {
      await replyTicket(ticket.id, side, body, next)
      setText('')
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border/60 pb-3">
        <div className="min-w-0">
          <p className="font-mono text-[11px] text-muted-foreground">
            {ticket.number}
            {schoolName ? ` · ${schoolName}` : ''}
          </p>
          <h2 className="font-semibold">{ticket.title}</h2>
          <p className="text-xs text-muted-foreground">
            {ticket.kind} · {ticket.module} · {ticket.severity} · {formatDate(ticket.createdAt)}
          </p>
        </div>
        {side === 'vendor' ? (
          <NativeSelect aria-label="Ticket status" className="w-36" options={STATUSES} value={ticket.status} onChange={(e) => setTicketStatus(ticket.id, e.target.value as TicketStatus).catch((err: unknown) => toast.error(errorMessage(err)))} />
        ) : (
          <TicketStatusBadge status={ticket.status} />
        )}
      </div>

      <ol className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto py-4 scrollbar-thin">
        {ticket.messages.map((m, i) => {
          const mine = m.from === side
          return (
            <li key={i} className={cn('flex max-w-[85%] flex-col gap-1', mine ? 'self-end items-end' : 'self-start')}>
              <span className="text-[11px] text-muted-foreground">
                {m.author} · {formatDate(m.at)}
              </span>
              <p className={cn('rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap', mine ? 'rounded-br-md bg-primary text-primary-foreground' : 'rounded-bl-md bg-muted')}>{m.text}</p>
            </li>
          )
        })}
      </ol>

      <div className="flex items-end gap-2 border-t border-border/60 pt-3">
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send()
          }}
          placeholder={side === 'vendor' ? 'Reply to the school…' : 'Write to the support team…'}
          className="min-h-16 flex-1"
          aria-label="Reply"
        />
        <Button onClick={send} disabled={!text.trim() || sending} aria-label="Send reply">
          <Send />
          Send
        </Button>
      </div>
    </div>
  )
}
