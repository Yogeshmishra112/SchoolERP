'use client'

import { useEffect, useState } from 'react'
import { Download, X } from 'lucide-react'
import { Button } from '@/components/ui/button'

/** Chrome / Edge / Android fire this when the app can be installed (src/app/manifest.ts). */
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const SNOOZE_KEY = 'school-ai-install-snoozed-until'
const SNOOZE_DAYS = 7

function isInstalled(): boolean {
  const standalone = window.matchMedia('(display-mode: standalone)').matches
  const iosStandalone = Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  return standalone || iosStandalone
}

function snoozed(key: string): boolean {
  try {
    return Number(localStorage.getItem(key) ?? 0) > Date.now()
  } catch {
    return false
  }
}

/**
 * "Install School AI" card, as in the MSM dashboard: opened from the home-screen or desktop icon the app runs full screen,
 * without the address bar. Shown only in a browser tab, when installing is possible: Chrome/Edge (one-click Install),
 * iPhone/iPad Safari (Share › Add to Home Screen) and Android browsers without the prompt (menu › Install app).
 * "Not now" hides it for a week. Never printed.
 */
export function InstallAppBanner({ appName = 'School AI', icon = '/icon-192.png', snoozeKey = SNOOZE_KEY, parentApp = false }: { appName?: string; icon?: string; snoozeKey?: string; parentApp?: boolean } = {}) {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null)
  const [hint, setHint] = useState<'ios' | 'android' | null>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    // The staff card stays off parent app pages (/p/<code>), which show their own with the school's name.
    // Read after load, not while rendering, so pages still prerender.
    if ((!parentApp && window.location.pathname.startsWith('/p/')) || isInstalled() || snoozed(snoozeKey)) return
    const ua = navigator.userAgent
    const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setDeferred(e as BeforeInstallPromptEvent)
      setVisible(true)
    }
    const onInstalled = () => setVisible(false)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    // iPhone/iPad Safari never fires the prompt, nor do some Android browsers: show the how-to there. Desktops get the
    // card only with the prompt.
    const manual = ios ? 'ios' : /Android/i.test(ua) ? 'android' : null
    const timer = manual
      ? window.setTimeout(() => {
          setHint(manual)
          setVisible(true)
        }, 1500)
      : undefined
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
      if (timer) window.clearTimeout(timer)
    }
  }, [parentApp, snoozeKey])

  if (!visible) return null

  async function install() {
    if (!deferred) return
    await deferred.prompt()
    const { outcome } = await deferred.userChoice
    setDeferred(null)
    if (outcome === 'accepted') setVisible(false)
  }

  function dismiss() {
    try {
      localStorage.setItem(snoozeKey, String(Date.now() + SNOOZE_DAYS * 86_400_000))
    } catch {
      // Private mode: it just shows again next time.
    }
    setVisible(false)
  }

  const text = deferred
    ? 'Install it on this device and open it from its icon: full screen, no address bar.'
    : hint === 'ios'
      ? 'In Safari tap Share, then Add to Home Screen. Open it from the icon: full screen, no address bar.'
      : 'Open the browser menu and choose Install app (or Add to Home screen). Open it from the icon: full screen.'

  return (
    <div
      role="dialog"
      aria-label={`Install ${appName}`}
      className="fixed inset-x-0 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-50 mx-auto w-[min(28rem,calc(100%-1.5rem))] rounded-2xl border bg-background/95 p-3 shadow-lg backdrop-blur-xl print:hidden"
    >
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- a fixed 36 px app icon */}
        <img src={icon} alt="" width={36} height={36} className="mt-0.5 size-9 shrink-0 rounded-xl border" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold tracking-tight">Install {appName}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{text}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {deferred ? (
              <Button size="sm" onClick={() => void install()}>
                <Download data-icon="inline-start" /> Install
              </Button>
            ) : null}
            <Button size="sm" variant="ghost" onClick={dismiss}>
              Not now
            </Button>
          </div>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={dismiss}>
          <X />
        </Button>
      </div>
    </div>
  )
}
