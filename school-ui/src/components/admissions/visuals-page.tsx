'use client'

import { useState } from 'react'
import { CalendarClock, GraduationCap, Percent, ScanSearch, Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EmptyState } from '@/components/shared/empty-state'
import { ErrorState } from '@/components/shared/error-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { AutoStatusBadge } from '@/components/shared/status-badge'
import { errorMessage } from '@/lib/api/client'
import { localToday } from '@/lib/api/dates'
import { useVisuals, type VisualRow } from '@/lib/api/admissions'

/** Admission Process › Visuals: one day's enquiry pipeline, seen three ways. */
export function AdmissionVisualsPage() {
  const [date, setDate] = useState(localToday())
  const [q, setQ] = useState('')
  const { data, isLoading, isError, error, refetch } = useVisuals(date)
  const filter = (rows: VisualRow[]) => rows.filter((r) => !q || `${r.studentName} ${r.counselor}`.toLowerCase().includes(q.toLowerCase()))

  return (
    <div className="flex flex-col gap-5">
      <title>Admission Visuals · SchoolERP</title>
      <PageHeader title="Admission Visuals" description="The day's enquiry pipeline, seen three ways." />
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="vis-date">Date</Label>
          <Input id="vis-date" type="date" max={localToday()} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="w-44" />
        </div>
        <div className="relative w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Search student or counselor" className="pl-8" placeholder="Search student / counselor" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={date === localToday() ? 'Enquiries today' : 'Enquiries that day'} value={data?.stats.enquiries ?? 0} icon={ScanSearch} tone="primary" loading={isLoading} />
        <StatCard label="Follow-ups due" value={data?.stats.followUpsDue ?? 0} icon={CalendarClock} tone="warning" loading={isLoading} hint="Due that day or overdue" />
        <StatCard label="Converted this month" value={data?.stats.convertedThisMonth ?? 0} icon={GraduationCap} tone="success" loading={isLoading} />
        <StatCard label="Conversion rate" value={`${data?.stats.conversionRate ?? 0}%`} icon={Percent} tone="info" loading={isLoading} hint="Converted ÷ all enquiries this session" />
      </div>

      {isLoading ? (
        <Skeleton className="h-80 w-full rounded-2xl" />
      ) : isError || !data ? (
        <ErrorState description={errorMessage(error)} onRetry={() => void refetch()} />
      ) : (
        <Tabs defaultValue="counselor">
          <TabsList>
            <TabsTrigger value="counselor">Counselor View</TabsTrigger>
            <TabsTrigger value="principal">Principal View</TabsTrigger>
            <TabsTrigger value="management">Management View</TabsTrigger>
          </TabsList>
          <TabsContent value="counselor" className="mt-4">
            <Rows
              rows={filter(data.counselorView)}
              note={data.counselorScope === 'mine' ? 'Your follow-ups due that day, and any you missed.' : 'Every counselor’s follow-ups due that day, and any missed.'}
              empty="No follow-ups due."
            />
          </TabsContent>
          <TabsContent value="principal" className="mt-4">
            <Rows rows={filter(data.principalView)} note="New enquiries received that day." empty="No enquiries that day." />
          </TabsContent>
          <TabsContent value="management" className="mt-4">
            <Rows rows={filter(data.managementView)} note="Everything that happened that day: new enquiries, follow-ups and admissions." empty="Nothing happened that day." />
          </TabsContent>
        </Tabs>
      )}
    </div>
  )
}

function Rows({ rows, note, empty }: { rows: VisualRow[]; note: string; empty: string }) {
  return (
    <GlassPanel className="flex flex-col gap-2 p-3 sm:p-4">
      <p className="text-sm text-muted-foreground">{note}</p>
      {!rows.length ? (
        <EmptyState icon={ScanSearch} title={empty} description="Pick another date to look back." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12">Sr.No</TableHead>
              <TableHead>Student Name</TableHead>
              <TableHead>Class</TableHead>
              <TableHead>Counselor</TableHead>
              <TableHead>Time</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r, i) => (
              <TableRow key={`${r.id}-${i}`}>
                <TableCell className="text-muted-foreground tabular-nums">{i + 1}</TableCell>
                <TableCell>
                  <span className="font-medium">{r.studentName}</span>
                  <span className="block font-mono text-xs text-muted-foreground">
                    {r.enquiryNo}
                    {r.mobile ? ` · ${r.mobile}` : ''}
                  </span>
                </TableCell>
                <TableCell>{r.className}</TableCell>
                <TableCell>{r.counselor}</TableCell>
                <TableCell className="whitespace-nowrap">{r.time}</TableCell>
                <TableCell className="text-sm">{r.what}</TableCell>
                <TableCell>
                  <AutoStatusBadge value={r.status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </GlassPanel>
  )
}
