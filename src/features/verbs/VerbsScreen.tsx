import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { PATHS } from '@/app/paths'
import { LinkButton } from '@/components/ui/LinkButton'
import { Panel } from '@/components/ui/Panel'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { ALL_IRREGULAR_VERBS, VERB_FAMILIES } from '@/content/irregularVerbs'
import { db } from '@/core/db'
import { BOX_INTERVAL_DAYS, dueVerbs, familyStars, MAX_BOX, troubleVerbs } from '@/core/verbs'
import { cn } from '@/lib/cn'
import { VerbCoachPanel } from './VerbCoachPanel'

/** Haqiqiy oraliqlar (moslashuv ko'paytuvchisi bilan): "1 → 3 → 7 → 16 → 35" */
function intervalsText(modifier: number): string {
  return BOX_INTERVAL_DAYS.slice(1)
    .map((days, i) => Math.round(days * (i + 1 >= 2 ? modifier : 1)))
    .join(' → ')
}

/** Duolingo kabi zigzag — markaz, o'ng, markaz, chap */
const ZIGZAG = ['ms-0', 'ms-12', 'ms-24', 'ms-12'] as const

/**
 * NOTO'G'RI FE'LLAR — oilalar yo'li.
 *
 * 76 ta fe'l 12 ta oila (naqsh) bo'yicha: avval o'zgarmaslar, oxirida
 * "sehrgarlar". Keyingi oila oldingisi kamida bir marta o'tilganda
 * ochiladi (⭐). Yulduzlar — oilaning ENG ZAIF fe'liga qarab: hammasi
 * 1-qutida ⭐, 3-qutida ⭐⭐, 5-qutida (uzoq xotira) ⭐⭐⭐.
 */
export function VerbsScreen() {
  const profileData = useLiveQuery(async () => {
    const profile = await db.profile.get('me')
    return { progress: profile?.irregularVerbs ?? {}, stats: profile?.verbStats }
  }, [])
  const progress = profileData?.progress

  if (!progress) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-extrabold">🔤 Noto‘g‘ri fe‘llar</h1>
        <Panel className="text-ink-600">Yuklanmoqda…</Panel>
      </div>
    )
  }

  const learned = ALL_IRREGULAR_VERBS.filter((verb) => (progress[verb.base]?.box ?? 0) >= 1).length
  const mastered = ALL_IRREGULAR_VERBS.filter((verb) => (progress[verb.base]?.box ?? 0) >= MAX_BOX).length
  const due = dueVerbs(progress, Date.now())
  const trouble = troubleVerbs(progress, profileData?.stats)

  return (
    <div className="flex flex-col gap-4">
      <header>
        <h1 className="text-2xl font-extrabold">🔤 Noto‘g‘ri fe‘llar</h1>
        <p className="mt-1 text-sm text-ink-600">
          {ALL_IRREGULAR_VERBS.length} ta eng ko‘p ishlatiladigan fe‘l — {VERB_FAMILIES.length} ta oila.
          Har oila bitta naqsh: uni tushunsangiz, hamma fe‘llari o‘zi esda qoladi.
        </p>
      </header>

      <Panel padding="sm" data-testid="verbs-summary">
        <div className="flex items-baseline justify-between">
          <span className="font-extrabold">
            {learned}/{ALL_IRREGULAR_VERBS.length} o‘rganildi
          </span>
          <span className="text-xs font-bold text-ink-600">🧠 {mastered} tasi uzoq xotirada</span>
        </div>
        <div className="mt-2">
          <ProgressBar value={learned} max={ALL_IRREGULAR_VERBS.length} label="Fe‘llar progressi" />
        </div>
      </Panel>

      {due.length > 0 && (
        <LinkButton to={PATHS.verbLesson('review')} block size="lg" data-testid="verbs-review">
          🔁 Takrorlash · {Math.min(due.length, 10)} ta fe‘l
        </LinkButton>
      )}

      {/* Murabbiy: xato turlari, qiyin mashq, adashtiriladigan juftlar */}
      <VerbCoachPanel stats={profileData?.stats} />

      {trouble.length > 0 && (
        <LinkButton to={PATHS.verbLesson('mistakes')} block variant="secondary" data-testid="verbs-mistakes">
          🎯 Xatolar ustida ishlash · {trouble.length} ta fe‘l
        </LinkButton>
      )}

      <ol className="flex flex-col gap-4" data-testid="verbs-path">
        {VERB_FAMILIES.map((family, index) => {
          const bases = family.verbs.map((verb) => verb.base)
          const stars = familyStars(bases, progress)
          const previousStars =
            index === 0
              ? 1
              : familyStars(
                  VERB_FAMILIES[index - 1]!.verbs.map((verb) => verb.base),
                  progress,
                )
          const locked = previousStars === 0
          const current = !locked && stars === 0

          return (
            <li key={family.id} className={cn('flex items-center gap-3', ZIGZAG[index % ZIGZAG.length])}>
              <FamilyNode
                id={family.id}
                emoji={family.emoji}
                stars={stars}
                locked={locked}
                current={current}
                label={family.title}
              />
              <div className="flex min-w-0 flex-col">
                <span className="font-bold">{family.title}</span>
                <span className="text-xs text-ink-600">
                  {family.pattern} · {family.verbs.length} fe‘l
                </span>
                <span className="text-xs" aria-label={`${stars} yulduz`}>
                  {'⭐'.repeat(stars)}
                  <span className="opacity-25">{'⭐'.repeat(3 - stars)}</span>
                </span>
              </div>
            </li>
          )
        })}
      </ol>

      <Panel padding="sm" className="text-sm text-ink-600">
        <h2 className="mb-1 font-extrabold text-ink-900">Nega oson yodlanadi?</h2>
        <ul className="flex list-disc flex-col gap-1 ps-4">
          <li>
            <b>Naqsh:</b> 76 ta fe‘l emas — 12 ta qoida. buy-bought, bring-brought, think-thought —
            bitta «-ought» oilasi.
          </li>
          <li>
            <b>Rang:</b> o‘zgargan harflar rangda (sle<b className="text-flame-700">pt</b>) — ko‘z faqat
            farqni eslaydi.
          </li>
          <li>
            <b>Ritm:</b> «go, went, gone» ovoz chiqarib — qo‘shiqdek esda qoladi.
          </li>
          <li>
            <b>Xato — qayta keladi:</b> adashilgan fe‘l dars oxirida yana so‘raladi va ertaga birinchi
            takrorga chiqadi.
          </li>
          <li>
            <b>Takror vaqtida:</b> {intervalsText(profileData?.stats?.intervalModifier ?? 1)} kun —
            unutish arafasida. Oraliqlar sizning xotirangizga qarab o‘zi sozlanadi.
          </li>
        </ul>
      </Panel>
    </div>
  )
}

function FamilyNode({
  id,
  emoji,
  stars,
  locked,
  current,
  label,
}: {
  id: string
  emoji: string
  stars: number
  locked: boolean
  current: boolean
  label: string
}) {
  const className = cn(
    'relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-2xl',
    locked
      ? 'border-2 border-ink-300 bg-white grayscale'
      : stars === 3
        ? 'bg-gradient-to-b from-flame-500 to-flame-600 shadow-[0_5px_0_0] shadow-flame-700'
        : 'bg-gradient-to-b from-brand-500 to-brand-700 shadow-[0_5px_0_0] shadow-brand-800',
    current && 'ring-4 ring-brand-300',
  )

  if (locked) {
    return (
      <div
        role="button"
        aria-disabled="true"
        aria-label={`${label} — oldingi oilani o‘ting`}
        data-testid={`family-${id}`}
        data-state="locked"
        className={className}
      >
        <span aria-hidden="true">🔒</span>
      </div>
    )
  }

  return (
    <Link
      to={PATHS.verbLesson(id)}
      aria-label={`${label} — ${stars} yulduz`}
      data-testid={`family-${id}`}
      data-state={current ? 'current' : 'open'}
      className={cn(className, 'tap-highlight-none transition-transform active:translate-y-0.5')}
    >
      <span aria-hidden="true">{emoji}</span>
    </Link>
  )
}

