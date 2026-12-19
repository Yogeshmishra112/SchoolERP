import type { Metadata } from 'next'
import { Plans } from '@/components/platform/plans'

export const metadata: Metadata = { title: 'Plans · Super Admin' }

export default function Page() {
  return <Plans />
}
