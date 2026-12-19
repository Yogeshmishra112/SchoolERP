import type { Metadata } from 'next'
import { PlatformSettings } from '@/components/platform/platform-settings'

export const metadata: Metadata = { title: 'Settings · Super Admin' }

export default function Page() {
  return <PlatformSettings />
}
