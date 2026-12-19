'use client'

import { notFound } from 'next/navigation'
import { screens } from '@/lib/screens/registry'
import { ListScreen } from './list-screen'

/** Looks up a config-driven screen by route on the client (configs hold functions and icons). */
export function ScreenPage({ route }: { route: string }) {
  const screen = screens[route]
  if (!screen) notFound()
  return (
    <>
      <title>{`${screen.title} · School AI`}</title>
      <ListScreen screen={screen} />
    </>
  )
}
