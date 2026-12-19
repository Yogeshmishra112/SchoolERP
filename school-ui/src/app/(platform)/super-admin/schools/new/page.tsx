import type { Metadata } from 'next'
import { RegisterSchool } from '@/components/platform/register-school'

export const metadata: Metadata = { title: 'Register School · Super Admin' }

export default function Page() {
  return <RegisterSchool />
}
