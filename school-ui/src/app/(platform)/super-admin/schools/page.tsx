import type { Metadata } from 'next'
import { SchoolsList } from '@/components/platform/schools-list'

export const metadata: Metadata = { title: 'All Schools · Super Admin' }

export default function Page() {
  return <SchoolsList />
}
