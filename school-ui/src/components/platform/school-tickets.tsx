'use client'

import { useState } from 'react'
import { LifeBuoy } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FormBody, initialValues, validate, type FormValue, type FormValues } from '@/components/screens/form-body'
import { TicketInbox } from '@/components/platform/ticket-inbox'
import { useAuth } from '@/lib/auth/auth-context'
import { createTicket } from '@/lib/platform/store'
import { TICKET_FORM } from '@/lib/screens/tools'
import { errorMessage } from '@/lib/api/client'

/** School side of support: its own tickets, raised to the Ribhava super admin inbox. */
export function SchoolTickets() {
  const { user, school } = useAuth()
  const [open, setOpen] = useState(false)
  const sections = TICKET_FORM.sections ?? []
  const [values, setValues] = useState<FormValues>(() => initialValues(sections))
  const [invalid, setInvalid] = useState<string[]>([])

  function onChange(name: string, value: FormValue) {
    setValues((v) => ({ ...v, [name]: value }))
    setInvalid((i) => i.filter((x) => x !== name))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const missing = validate(sections, values)
    if (missing.length || !school) {
      setInvalid(missing)
      toast.error('Fill the required fields.')
      return
    }
    const v = (k: string) => String(values[k] ?? '').trim()
    const text = [v('what'), v('steps') && `Steps: ${v('steps')}`, v('expected') && `Expected: ${v('expected')}`, v('screen') && `Screen: ${v('screen')}`].filter(Boolean).join('\n\n')
    let t: Awaited<ReturnType<typeof createTicket>>
    try {
      t = await createTicket({ kind: v('kind'), module: v('module') || 'General', title: v('title'), severity: v('severity'), text, screen: v('screen') || undefined })
    } catch (err) {
      toast.error(errorMessage(err))
      return
    }
    toast.success(`Ticket ${t.number} raised. The support team will reply here.`)
    setOpen(false)
    setValues(initialValues(sections))
  }

  return (
    <>
      <title>My tickets · SchoolERP</title>
      <TicketInbox
        side="school"
        author={user?.name ?? 'School user'}
        schoolId={school?.id}
        title="My tickets"
        description="Track your bugs, complaints, suggestions and requests — and chat with our team."
        actions={
          <Button onClick={() => setOpen(true)}>
            <LifeBuoy />
            New ticket
          </Button>
        }
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-3xl">
          <form onSubmit={submit} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>{TICKET_FORM.title}</DialogTitle>
              <DialogDescription>{TICKET_FORM.description}</DialogDescription>
            </DialogHeader>
            <div className="max-h-[60vh] overflow-y-auto pr-1">
              <FormBody sections={sections} values={values} onChange={onChange} invalid={invalid} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Submit</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
