'use client'

import Link from 'next/link'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { ArrowRight, BookOpen, Lightbulb, MapPin, Printer, Search } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { FAQ, GUIDE, PARTS, ROLE_LABEL, ROLE_PATHS, type GuideRole, type GuideTopic, type Lang } from '@/lib/guide/content'

// ---- language, remembered on this device -------------------------------------------------------------------------------
const LANG_KEY = 'school-ai-guide-lang'
const listeners = new Set<() => void>()
const langStore = {
  get: (): Lang => {
    try {
      return localStorage.getItem(LANG_KEY) === 'hi' ? 'hi' : 'en'
    } catch {
      return 'en'
    }
  },
  set: (l: Lang) => {
    try {
      localStorage.setItem(LANG_KEY, l)
    } catch {
      // private mode: the choice lasts until the page closes
    }
    listeners.forEach((f) => f())
  },
  subscribe: (f: () => void) => {
    listeners.add(f)
    return () => listeners.delete(f)
  },
}

const UI = {
  title: { en: 'User Guide', hi: 'उपयोग गाइड' },
  intro: {
    en: 'How to run your school on School AI, step by step. Pick your role to see what to learn first, or search for a task.',
    hi: 'School AI पर अपना स्कूल चलाने का तरीका, कदम-दर-कदम। पहले क्या सीखें यह देखने के लिए अपनी भूमिका चुनें, या किसी काम को खोजें।',
  },
  print: { en: 'Print', hi: 'प्रिंट' },
  search: { en: 'Search the guide, e.g. "receipt", "attendance", "TC"', hi: 'गाइड में खोजें, जैसे "रसीद", "हाज़िरी", "TC"' },
  all: { en: 'Everyone', hi: 'सभी' },
  firstWeek: { en: 'Your first week as', hi: 'आपका पहला हफ़्ता:' },
  firstWeekHint: { en: 'Read these in order. Each opens its section below.', hi: 'इन्हें क्रम से पढ़ें। हर एक नीचे अपना भाग खोलता है।' },
  contents: { en: 'Contents', hi: 'विषय-सूची' },
  where: { en: 'Where', hi: 'कहाँ' },
  open: { en: 'Open screen', hi: 'स्क्रीन खोलें' },
  steps: { en: 'Steps', hi: 'कदम' },
  tips: { en: 'Good to know', hi: 'ध्यान दें' },
  faq: { en: 'Common questions', hi: 'अक्सर पूछे जाने वाले सवाल' },
  none: { en: 'Nothing matches. Try another word, or clear the search.', hi: 'कुछ नहीं मिला। कोई और शब्द आज़माएँ, या खोज साफ़ करें।' },
  forRoles: { en: 'For', hi: 'किसके लिए' },
} as const

const ROLES: GuideRole[] = ['admin', 'principal', 'accountant', 'teacher', 'reception']

function topicText(topic: GuideTopic): string {
  const parts = [topic.title, topic.summary, ...topic.steps, ...(topic.tips ?? [])]
  return [topic.where ?? '', ...parts.flatMap((p) => [p.en, p.hi])].join(' ').toLowerCase()
}

/** Overview › User Guide: the whole guide in English or Hindi, by role and by part, searchable and printable. */
export function UserGuidePage() {
  const lang = useSyncExternalStore(langStore.subscribe, langStore.get, () => 'en' as Lang)
  const [role, setRole] = useState<GuideRole | null>(null)
  const [query, setQuery] = useState('')

  const topics = useMemo(() => {
    const q = query.trim().toLowerCase()
    return GUIDE.filter((g) => (!role || g.roles.includes(role)) && (!q || topicText(g).includes(q)))
  }, [role, query])
  const byId = useMemo(() => new Map(GUIDE.map((g) => [g.id, g])), [])
  const parts = PARTS.map((p) => ({ ...p, topics: topics.filter((g) => g.part === p.id) })).filter((p) => p.topics.length)

  return (
    <div className="flex flex-col gap-5" lang={lang}>
      <title>{`${UI.title[lang]} · School AI`}</title>
      <PageHeader title={UI.title[lang]} description={UI.intro[lang]}>
        <div role="radiogroup" aria-label="Language / भाषा" className="flex rounded-lg border p-0.5 print:hidden">
          {(['en', 'hi'] as const).map((l) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={lang === l}
              onClick={() => langStore.set(l)}
              className={cn('rounded-md px-3 py-1 text-sm font-medium transition-colors', lang === l ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}
            >
              {l === 'en' ? 'English' : 'हिन्दी'}
            </button>
          ))}
        </div>
        <Button variant="outline" className="print:hidden" onClick={() => window.print()}>
          <Printer data-icon="inline-start" /> {UI.print[lang]}
        </Button>
      </PageHeader>

      {/* Role and search */}
      <div className="flex flex-col gap-3 print:hidden">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={UI.forRoles[lang]}>
          {[null, ...ROLES].map((r) => (
            <button
              key={r ?? 'all'}
              type="button"
              role="radio"
              aria-checked={role === r}
              onClick={() => setRole(r)}
              className={cn(
                'rounded-full border px-3 py-1 text-sm transition-colors',
                role === r ? 'border-primary bg-primary text-primary-foreground' : 'bg-background text-muted-foreground hover:text-foreground',
              )}
            >
              {r ? ROLE_LABEL[r][lang] : UI.all[lang]}
            </button>
          ))}
        </div>
        <div className="relative max-w-xl">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={UI.search[lang]} aria-label={UI.search[lang]} className="pl-9" />
        </div>
      </div>

      {role && !query ? (
        <section className="rounded-2xl border bg-primary/5 p-4 print:hidden">
          <h2 className="font-semibold">
            {UI.firstWeek[lang]} {ROLE_LABEL[role][lang]}
          </h2>
          <p className="mb-3 text-sm text-muted-foreground">{UI.firstWeekHint[lang]}</p>
          <ol className="grid gap-2 sm:grid-cols-2">
            {ROLE_PATHS[role].map((id, i) => {
              const g = byId.get(id)
              return g ? (
                <li key={id}>
                  <a href={`#${id}`} className="flex items-center gap-3 rounded-lg border bg-background p-2.5 text-sm hover:border-primary">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{i + 1}</span>
                    <span className="min-w-0">{g.title[lang]}</span>
                  </a>
                </li>
              ) : null
            })}
          </ol>
        </section>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
        {/* Contents */}
        <nav aria-label={UI.contents[lang]} className="hidden lg:block print:hidden">
          <div className="sticky top-20 flex max-h-[calc(100vh-6rem)] flex-col gap-3 overflow-y-auto pr-1 text-sm">
            <p className="font-semibold">{UI.contents[lang]}</p>
            {parts.map((p) => (
              <div key={p.id}>
                <p className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">{p.title[lang]}</p>
                <ul className="flex flex-col gap-0.5 border-l pl-3">
                  {p.topics.map((g) => (
                    <li key={g.id}>
                      <a href={`#${g.id}`} className="block py-0.5 text-muted-foreground hover:text-foreground">
                        {g.title[lang]}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <a href="#faq" className="text-muted-foreground hover:text-foreground">
              {UI.faq[lang]}
            </a>
          </div>
        </nav>

        <div className="flex min-w-0 flex-col gap-8">
          {parts.length === 0 ? <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{UI.none[lang]}</p> : null}
          {parts.map((p) => (
            <section key={p.id} className="flex flex-col gap-4">
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <BookOpen className="size-5 text-primary" /> {p.title[lang]}
              </h2>
              {p.topics.map((g) => (
                <TopicCard key={g.id} topic={g} lang={lang} />
              ))}
            </section>
          ))}

          {!query && !role ? (
            <section id="faq" className="flex scroll-mt-20 flex-col gap-3">
              <h2 className="text-lg font-semibold">{UI.faq[lang]}</h2>
              {FAQ.map((f, i) => (
                <details key={i} className="group rounded-xl border bg-card p-4 open:shadow-sm print:open:shadow-none" open={false}>
                  <summary className="cursor-pointer list-none font-medium marker:hidden">
                    <span className="mr-2 text-primary group-open:rotate-90">›</span>
                    {f.q[lang]}
                  </summary>
                  <p className="mt-2 text-sm text-muted-foreground">{f.a[lang]}</p>
                </details>
              ))}
            </section>
          ) : null}
        </div>
      </div>
    </div>
  )
}

function TopicCard({ topic, lang }: { topic: GuideTopic; lang: Lang }) {
  return (
    <article id={topic.id} className="scroll-mt-20 rounded-2xl border bg-card p-4 shadow-xs break-inside-avoid sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-base font-semibold">{topic.title[lang]}</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">{topic.summary[lang]}</p>
        </div>
        {topic.href ? (
          <Button size="sm" variant="outline" className="shrink-0 print:hidden" render={<Link href={topic.href} />} nativeButton={false}>
            {UI.open[lang]} <ArrowRight data-icon="inline-end" />
          </Button>
        ) : null}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {topic.where ? (
          <span className="flex items-center gap-1">
            <MapPin className="size-3.5" /> {UI.where[lang]}: <span className="font-medium text-foreground">{topic.where}</span>
          </span>
        ) : null}
        <span>
          {UI.forRoles[lang]}: {topic.roles.map((r) => ROLE_LABEL[r][lang]).join(', ')}
        </span>
      </div>

      <ol className="mt-4 flex flex-col gap-2.5" aria-label={UI.steps[lang]}>
        {topic.steps.map((s, i) => (
          <li key={i} className="flex gap-3 text-sm leading-relaxed">
            <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border bg-muted text-xs font-semibold">{i + 1}</span>
            <span className="min-w-0 pt-0.5">{s[lang]}</span>
          </li>
        ))}
      </ol>

      {topic.tips?.length ? (
        <div className="mt-4 rounded-xl bg-amber-500/10 p-3 text-sm">
          <p className="mb-1 flex items-center gap-1.5 font-medium">
            <Lightbulb className="size-4 text-amber-600" /> {UI.tips[lang]}
          </p>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-muted-foreground">
            {topic.tips.map((tip, i) => (
              <li key={i}>{tip[lang]}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </article>
  )
}
