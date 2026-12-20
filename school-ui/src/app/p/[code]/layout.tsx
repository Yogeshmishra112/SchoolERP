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
    // Replaces School AI's manifest on these pages. Next streams it into <body>, so HEAD_SCRIPT below also puts it in <head>.
    manifest: `${base}/app.webmanifest`,
    appleWebApp: { capable: true, title: name, statusBarStyle: 'default' },
    icons: { icon: `${base}/app-icon?size=192`, apple: `${base}/app-icon?size=180` },
  }
}

/**
 * Runs first, while the page is still loading:
 * - Puts the install manifest link in <head>. Next streams this page's metadata (it depends on the school code) into
 *   <body>, and Chrome reads a manifest only from <head>: from <body> it says the app cannot be installed.
 * - Keeps Chrome's one-time "this can be installed" event for the install card (install-app-banner.tsx), which loads later.
 */
const HEAD_SCRIPT = [
  "(function(){var p=location.pathname.split('/');if(p[1]!=='p'||!p[2])return;",
  "var href='/p/'+p[2].toLowerCase()+'/app.webmanifest';",
  "if(!document.head.querySelector('link[rel=manifest]')){var l=document.createElement('link');l.rel='manifest';l.href=href;document.head.appendChild(l)}})();",
  "window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__installPrompt=e;window.dispatchEvent(new Event('installpromptready'))})",
].join('')

export default function ParentAppLayout({ children }: LayoutProps<'/p/[code]'>) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: HEAD_SCRIPT }} />
      {children}
    </>
  )
}
