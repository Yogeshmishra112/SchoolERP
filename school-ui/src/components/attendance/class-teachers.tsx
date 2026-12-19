'use client'

import { Lock } from 'lucide-react'
import { toast } from 'sonner'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { EmptyState } from '@/components/shared/empty-state'
import { ErrorState } from '@/components/shared/error-state'
import { GlassPanel } from '@/components/shared/glass-panel'
import { PageHeader } from '@/components/shared/page-header'
import { useAssignClassTeacher, useClassTeachers } from '@/lib/api/attendance'
import { errorMessage } from '@/lib/api/client'
import { useAuth } from '@/lib/auth/auth-context'

/** Attendance → Class Teachers: who takes each section's register this session. */
export function ClassTeachers() {
  const { hasPermission, session } = useAuth()
  const { data, isLoading, isError, refetch } = useClassTeachers()
  const assign = useAssignClassTeacher()

  if (!hasPermission('attendance.manage')) {
    return <EmptyState icon={Lock} title="No access" description="Assigning class teachers needs the Attendance › Manage permission." />
  }

  async function change(classId: string, section: string, label: string, staffId: string) {
    try {
      await assign.mutateAsync({ classId, section, staffId: staffId || null })
      const name = data?.staff.find((s) => s.id === staffId)?.name
      toast.success(name ? `${name} is now class teacher of ${label}.` : `${label} has no class teacher now.`)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const teachersFirst = data ? [...data.staff].sort((a, b) => Number(b.role === 'Teacher') - Number(a.role === 'Teacher')) : []

  return (
    <div className="flex flex-col gap-5">
      <title>Class Teachers · SchoolERP</title>
      <PageHeader
        title="Class Teachers"
        description={`Session ${session ?? ''} · the class teacher takes that section's daily register. Admin and principal can mark any class.`}
      />
      <GlassPanel className="p-3 sm:p-4">
        {isLoading ? (
          <Skeleton className="h-96 w-full" />
        ) : isError || !data ? (
          <ErrorState onRetry={() => void refetch()} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Class</TableHead>
                <TableHead className="text-right">Students</TableHead>
                <TableHead>Class teacher</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.sections.map((s) => (
                <TableRow key={`${s.classId}:${s.section}`}>
                  <TableCell className="font-medium">{s.label}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.enrolled}</TableCell>
                  <TableCell>
                    <select
                      value={s.classTeacher?.staffId ?? ''}
                      disabled={assign.isPending}
                      onChange={(e) => void change(s.classId, s.section, s.label, e.target.value)}
                      aria-label={`Class teacher of ${s.label}`}
                      className="h-8 w-full max-w-72 rounded-lg border border-input bg-transparent px-2.5 text-sm dark:bg-input/30 [&>option]:bg-popover"
                    >
                      <option value="">— Not assigned —</option>
                      {teachersFirst.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} · {t.role ?? 'Staff'} ({t.empCode})
                        </option>
                      ))}
                    </select>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </GlassPanel>
      <p className="text-xs text-muted-foreground">A teacher can only mark a class after they have a SchoolERP login (HR › Staff › Access).</p>
    </div>
  )
}
