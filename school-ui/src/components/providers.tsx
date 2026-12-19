'use client'

import { ThemeProvider } from 'next-themes'
import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { ApiError, errorMessage } from '@/lib/api/client'
import { Toaster } from '@/components/ui/sonner'
import { AuthProvider } from '@/lib/auth/auth-context'
import { InstallAppBanner } from '@/components/layout/install-app-banner'

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        // Any data that fails to load says so once, with the reason, even on a screen that has no
        // error message of its own; otherwise an empty table could be read as "there is nothing".
        // A screen that shows its own message can opt out with meta: { inlineError: true }.
        queryCache: new QueryCache({
          onError: (err, query) => {
            if (err instanceof ApiError && (err.status === 401 || err.status === 403 || err.status === 404)) return
            if (query.meta?.inlineError) return
            const msg = errorMessage(err)
            if (query.state.data !== undefined) toast.warning(`Could not refresh: ${msg}`, { id: `refresh:${msg}` })
            else toast.error(`Some information could not load. ${msg}`, { id: `load:${msg}` })
          },
        }),
        defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 } },
      }),
  )

  // Safety net: a failed API call that no screen handled still tells the user, instead of failing silently.
  useEffect(() => {
    const onRejection = (e: PromiseRejectionEvent) => {
      const err = e.reason
      const fromApi = err instanceof ApiError || err instanceof TypeError || (err instanceof DOMException && err.name === 'TimeoutError')
      if (fromApi) toast.error(errorMessage(err))
    }
    window.addEventListener('unhandledrejection', onRejection)
    return () => window.removeEventListener('unhandledrejection', onRejection)
  }, [])

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          {children}
          <Toaster position="top-right" richColors />
          <InstallAppBanner />
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  )
}
