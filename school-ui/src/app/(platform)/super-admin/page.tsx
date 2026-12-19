import type { Metadata } from 'next'
import { PlatformDashboard } from '@/components/platform/platform-dashboard'

export const metadata: Metadata = { title: 'Super Admin' }

export default function Page() {
  return <PlatformDashboard />
}
