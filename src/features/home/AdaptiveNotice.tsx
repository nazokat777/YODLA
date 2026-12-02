import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { PATHS } from '@/app/paths'
import { Panel } from '@/components/ui/Panel'
import { measuredRetention } from '@/core/adaptive'
import { db } from '@/core/db'

/** Oxirgi ko'rilgan sozlash vaqti — faqat shu qurilmada */
const SEEN_KEY = 'yodla:adaptive-seen'

function readSeen(): number {
  try {
    return Number(localStorage.getItem(SEEN_KEY) ?? 0)
  } catch {
    return 0
  }
}

/**
 * "ILOVA SIZGA MOSLASHDI" — bosh ekranda bir martalik xabar.
 *
 * Moslashuv dvigateli takror oraliqlarini o'zi o'zgartirganda bola va
 * ota-ona buni BILISHI kerak: jim o'zgarish "nega bu so'z erta/kech
 * chiqdi?" degan savol tug'diradi. Xabar har yangi sozlashda BIR MARTA
 * chiqadi, yopilgach qaytmaydi; batafsili Profilda.
 */
export function AdaptiveNotice() {
  const [seenAt, setSeenAt] = useState(readSeen)
  const adaptive = useLiveQuery(async () => (await db.profile.get('me'))?.adaptive)
  const history = adaptive?.modifierHistory
  const last = history?.at(-1)
  // HOZIRGI eslash darajasi — Profildagi raqam bilan bir xil bo'lsin
  const retention = measuredRetention(adaptive?.recallLog ?? []) ?? last?.retention ?? 0

  if (!last || last.at <= seenAt) return null

  // Yo'nalish OLDINGI qiymatga nisbatan: 1.3 → 1.2 ham "ertaroq qaytadi"
  const previous = history?.at(-2)?.value ?? 1
  const longer = last.value > previous
  const dismiss = () => {
    setSeenAt(last.at)
    try {
      localStorage.setItem(SEEN_KEY, String(last.at))
    } catch {
      // Saqlab bo'lmasa — shu seansda yopiladi
    }
  }

  return (
    <Panel data-home-card tone="brand" padding="sm" data-testid="adaptive-notice">
      <div className="flex items-start gap-2">
        <span aria-hidden="true" className="text-2xl leading-none">
          🧬
        </span>
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-bold">Ilova sizga moslashdi</p>
          <p className="text-ink-600">
            Siz takrorda {Math.round(retention * 100)}% so‘zni eslayapsiz —{' '}
            {longer
              ? 'shuning uchun so‘zlar endi biroz kechroq qaytadi: bilganingizga vaqt ketmaydi.'
              : 'shuning uchun so‘zlar endi biroz ertaroq qaytadi: unutilmasdan oldin.'}
          </p>
          <Link to={PATHS.profile} className="mt-1 inline-block text-xs font-bold text-brand-700">
            Batafsil →
          </Link>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Yopish"
          className="tap-highlight-none -me-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-600"
        >
          ✕
        </button>
      </div>
    </Panel>
  )
}
