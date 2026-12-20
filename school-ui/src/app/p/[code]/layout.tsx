import type { Metadata } from 'next'
import { getParentBrand, parentBase } from '@/lib/parent-brand'

/**
 * Each school's own parent app: its Short Name as the title and home-screen name, its logo as the icon,
 * and its own install manifest, so it installs separately from the staff "School AI" app.
 */
export async function generateMetadata({ params }: LayoutProps<'/p/[code]'>): Promise<Metadata> {
  const { code } = await params
  const brand = await getParentBrand(code)
  const base = parentBase(code)
  const name = brand?.shortName ?? 'Parent app'
  return {
    title: { absolute: brand ? `${name} · Parent app` : 'Parent app' },
    description: brand ? `${brand.name}: parent app` : 'School parent app',
    applicationName: name,
    manifest: `${base}/app.webmanifest`,
    appleWebApp: { capable: true, title: name, statusBarStyle: 'default' },
    icons: { icon: `${base}/app-icon?size=192`, apple: `${base}/app-icon?size=180` },
  }
}

/**
 * Chrome announces "this can be installed" once, early in the page load, often before the app has loaded.
 * Keep it so the install card (install-app-banner.tsx) can still offer the Install button.
 */
const CATCH_INSTALL = "window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__installPrompt=e;window.dispatchEvent(new Event('installpromptready'))})"

export default function ParentAppLayout({ children }: LayoutProps<'/p/[code]'>) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: CATCH_INSTALL }} />
      {children}
    </>
  )
}
