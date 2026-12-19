import { AuthGate } from '@/components/layout/auth-gate'
import { AppShell } from '@/components/layout/app-shell'
import { PlatformLoader } from '@/components/platform/platform-loader'

export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate area="platform">
      <AppShell variant="platform">
        <PlatformLoader>{children}</PlatformLoader>
      </AppShell>
    </AuthGate>
  )
}
