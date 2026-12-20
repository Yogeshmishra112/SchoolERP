import { ImageResponse } from 'next/og'
import { API_URL } from '@/lib/api/client'
import { getParentBrand } from '@/lib/parent-brand'

const SIZES = [180, 192, 512]

/** The parent app icon: the school logo on white, or the Short Name on the brand colour when there is no logo. */
export async function GET(req: Request, ctx: RouteContext<'/p/[code]/app-icon'>) {
  const { code } = await ctx.params
  const q = new URL(req.url).searchParams
  const size = SIZES.includes(Number(q.get('size'))) ? Number(q.get('size')) : 192
  // A maskable icon is cropped to a circle or squircle by the phone: keep the content in the middle 60%.
  const inner = q.get('maskable') === '1' ? 0.6 : 0.78
  const brand = await getParentBrand(code)
  const label = (brand?.shortName ?? 'App').slice(0, 6)
  const logo = brand?.hasLogo ? `${API_URL}/parent/${encodeURIComponent(code.toLowerCase())}/logo` : null
  const fontSize = size * inner * (label.length <= 2 ? 0.55 : label.length <= 3 ? 0.42 : label.length <= 4 ? 0.33 : 0.27)
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: logo ? '#FFFFFF' : '#1E40AF' }}>
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- rendered to a PNG, not a page
          <img src={logo} width={Math.round(size * inner)} height={Math.round(size * inner)} style={{ objectFit: 'contain' }} alt="" />
        ) : (
          <span style={{ color: '#FFFFFF', fontSize, fontWeight: 700, letterSpacing: -1 }}>{label}</span>
        )}
      </div>
    ),
    { width: size, height: size, headers: { 'Cache-Control': 'public, max-age=3600' } },
  )
}
