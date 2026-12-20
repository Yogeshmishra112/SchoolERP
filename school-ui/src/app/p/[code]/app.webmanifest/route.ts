import { getParentBrand, parentBase } from '@/lib/parent-brand'

/** The install manifest for one school's parent app: its own id and scope, name and icon. */
export async function GET(_req: Request, ctx: RouteContext<'/p/[code]/app.webmanifest'>) {
  const { code } = await ctx.params
  const brand = await getParentBrand(code)
  if (!brand) return new Response('Not found', { status: 404 })
  const base = parentBase(code)
  const manifest = {
    id: `${base}/`,
    name: `${brand.shortName} · ${brand.name}`,
    short_name: brand.shortName,
    description: `${brand.name}: attendance, homework, fees and results for parents.`,
    // ?app=1 tells the page it was opened from this app's own icon (parent-app.tsx).
    start_url: `${base}?app=1`,
    scope: `${base}`,
    display: 'standalone',
    background_color: '#FFFFFF',
    theme_color: '#FFFFFF',
    icons: [
      { src: `${base}/app-icon?size=192`, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: `${base}/app-icon?size=512`, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: `${base}/app-icon?size=512&maskable=1`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
  return new Response(JSON.stringify(manifest), { headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'public, max-age=600' } })
}
