import type { MetadataRoute } from 'next'

/**
 * Lets the browser install the app (Install app / Add to Home Screen), like the MSM dashboard: Ribhava R icon, home-screen
 * title "School AI", opens full screen without the address bar.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'School AI',
    short_name: 'School AI',
    description: 'School management: admissions, students, fees, attendance, exams, HR and more.',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    background_color: '#FFFFFF',
    theme_color: '#FFFFFF',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
