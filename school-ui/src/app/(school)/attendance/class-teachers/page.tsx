import { Suspense } from 'react'
import { ClassTeachers } from '@/components/attendance/class-teachers'
import { PageSkeleton } from '@/components/shared/page-skeleton'

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ClassTeachers />
    </Suspense>
  )
}
