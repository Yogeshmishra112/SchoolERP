import type { Metadata } from 'next'
import { Subscriptions } from '@/components/platform/subscriptions'

export const metadata: Metadata = { title: 'Subscriptions · Super Admin' }

export default function Page() {
  return <Subscriptions />
}
