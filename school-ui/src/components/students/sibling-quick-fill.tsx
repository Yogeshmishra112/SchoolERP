'use client'

import { useState } from 'react'
import { Search, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { FormValues } from '@/components/screens/form-body'
import { api, errorMessage } from '@/lib/api/client'
import { useStudentSearch, type ApiStudent } from '@/lib/api/students'

/** "Ramesh Kumar Gupta" → first / middle / last. */
function split(full: string | null | undefined): [string, string, string] {
  const p = (full ?? '').trim().split(/\s+/).filter(Boolean)
  if (p.length <= 1) return [p[0] ?? '', '', '']
  return [p[0]!, p.slice(1, -1).join(' '), p.at(-1)!]
}

const s = (v: unknown) => (v === null || v === undefined ? '' : String(v))

/**
 * The form values a sibling shares: parents, guardian, address, community, category, caste and transport.
 * Student fields (name, DOB, Aadhaar, class, admission) are not touched. Parent Aadhaar is only stored
 * masked, so it is not copied.
 */
export function siblingValues(sib: ApiStudent): FormValues {
  const p = sib.parents ?? {}
  const a = sib.addressDetail ?? {}
  const [ff, fm, fl] = split(sib.fatherName)
  const [mf, mm, ml] = split(sib.motherName)
  const [gf, gm, gl] = split(s(p.guardianName))
  const v: FormValues = {
    fatherFirst: ff,
    fatherMiddle: fm,
    fatherLast: fl,
    motherFirst: mf,
    motherMiddle: mm,
    motherLast: ml,
    guardianFirst: gf,
    guardianMiddle: gm,
    guardianLast: gl,
    guardianRelation: s(p.guardianRelation),
    currentAddress: s(a.line ?? sib.address),
    currentState: s(a.state),
    currentDistrict: s(a.district ?? sib.district),
    currentPin: s(a.pin),
    sameAddress: !!a.sameAsCurrent,
    permanentAddress: s(a.permanentLine),
    permanentState: s(a.permanentState),
    permanentDistrict: s(a.permanentDistrict),
    permanentPin: s(a.permanentPin),
    community: s(sib.community),
    category: s(sib.category),
    caste: s(sib.caste),
    usingTransport: sib.transport ? 'Yes' : 'No',
    transportFee: s(sib.transport?.fee),
    transportVehicle: s(sib.transport?.vehicle),
    transportRoute: s(sib.transport?.route),
    transportStop: s(sib.transport?.stop),
  }
  for (const who of ['father', 'mother', 'guardian'])
    for (const k of ['Mobile', 'Email', 'Occupation', 'Dob', 'Income']) v[`${who}${k}`] = s(p[`${who}${k}`])
  return v
}

/** Create Student › Sibling Search — Quick Fill. */
export function SiblingQuickFill({ setMany }: { setMany: (patch: FormValues) => void }) {
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState<string | null>(null)
  const results = useStudentSearch(picked ? '' : q)

  async function pick(id: string, name: string) {
    try {
      const sib = await api.get<ApiStudent>(`/students/${id}`)
      setMany(siblingValues(sib))
      setPicked(`${name} (${sib.classLabel})`)
      toast.success(`Parent, address and family details copied from ${name}. Check them before saving.`)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="f-sibling">Search sibling by name, admission no or mobile</Label>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          id="f-sibling"
          className="pl-8"
          type="search"
          placeholder="Type at least 2 letters"
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setPicked(null)
          }}
        />
      </div>
      {picked ? (
        <p className="flex items-center gap-1.5 text-xs text-success">
          <Users className="size-3.5" /> Copied from {picked}
        </p>
      ) : q.trim().length >= 2 ? (
        <div className="rounded-lg border border-border/70">
          {results.isLoading ? (
            <p className="px-3 py-2 text-xs text-muted-foreground">Searching…</p>
          ) : results.isError ? (
            <p className="px-3 py-2 text-xs text-destructive">Search failed. {errorMessage(results.error)}</p>
          ) : !results.data?.items.length ? (
            <p className="px-3 py-2 text-xs text-muted-foreground">No active student matches “{q.trim()}”.</p>
          ) : (
            results.data.items.map((r) => (
              <button
                key={r.id}
                type="button"
                className="flex w-full items-center justify-between gap-3 border-b border-border/50 px-3 py-2 text-left text-sm last:border-0 hover:bg-muted/60"
                onClick={() => void pick(r.id, r.name)}
              >
                <span>
                  <span className="font-medium">{r.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {r.classLabel} · Father {r.fatherName || '—'}
                  </span>
                </span>
                <span className="font-mono text-xs text-muted-foreground">{r.admissionNo}</span>
              </button>
            ))
          )}
        </div>
      ) : null}
    </div>
  )
}
