import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { PATHS } from '@/app/paths'
import { Panel } from '@/components/ui/Panel'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { computeLanguageStats, db, planKey } from '@/core/db'
import { buildBooks, dailyTask, newWordsToday, nextUnitOfBook, planPace, planProgress } from '@/core/books'
import { newWordsBudget } from '@/core/adaptive'
import { LESSON_NEW_WORDS } from '@/core/lesson/order'
import { startOfDay } from '@/lib/date'
import { LinkButton } from '@/components/ui/LinkButton'
import { buildUnits } from '@/core/path'
import { useTopicOrder } from './useTopicOrder'
import type { CardRecord } from '@/core/db'
import { useSettingsStore } from '@/stores/useSettingsStore'

interface PlanCardProps {
  /** Shu tildagi kartalar — bosh ekran ularni baribir o'qiydi */
  cards: CardRecord[] | undefined
}

/**
 * BOSH EKRANDAGI REJA — bugungi chek-ro'yxat.
 *
 * Reja tanlanmagan bo'lsa: taklif ("kitobni necha kunda tugatamiz?").
 * Tanlangan bo'lsa: bugungi ulush, bajarilgani, rejaga nisbatan holat
 * va tugash sanasi. Bola bosh ekranda "bugun nima qilishim kerak"
 * degan savolga bir qarashda javob oladi.
 */
export function PlanCard({ cards }: PlanCardProps) {
  const learningLanguage = useSettingsStore((s) => s.learningLanguage)
  const startingLevel = useSettingsStore((s) => s.startingLevel)
  const topicOrder = useTopicOrder(learningLanguage)

  const state = useLiveQuery(async () => {
    if (!learningLanguage) return null
    const profile = await db.profile.get('me')
    return {
      language: learningLanguage,
      plans: profile?.studyPlans ?? {},
    }
  }, [learningLanguage])

  if (!cards || !learningLanguage || state?.language !== learningLanguage) return null

  const books = buildBooks(cards)
  // Rejasi bor kitoblardan BIRINCHISI — bir vaqtda bitta maqsad
  const active = books
    .map((book) => ({ book, record: state.plans[planKey(learningLanguage, book.id)] }))
    .find((entry) => entry.record !== undefined)

  if (!active?.record) {
    const biggest = books.reduce<{ words: number } | null>(
      (best, book) => (best === null || book.words > best.words ? book : best),
      null,
    )
    if (!biggest) return null

    return (
      <Link to={PATHS.books} data-home-card data-testid="plan-invite" className="block">
        <Panel interactive className="flex items-center gap-3">
          <span className="text-2xl" aria-hidden="true">
            🗺️
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="font-bold">🧠 Mnemonika — kitobni tugatish rejasi</span>
            <span className="text-sm text-ink-600">
              Kitobni necha kunda tugatasiz? Reja tuzing — kunlik ulush, chek-ro‘yxat va eslatma
              o‘zi tayyorlanadi.
            </span>
          </span>
          <span aria-hidden="true" className="ms-auto text-ink-600">
            ›
          </span>
        </Panel>
      </Link>
    )
  }

  const { book, record } = active
  const plan = {
    bookId: record.bookId,
    days: record.days,
    startedAt: record.startedAt,
    learnedAtStart: record.learnedAtStart,
  }
  const progress = planProgress(book, plan, Date.now())
  // Qolgan kunlarga bo'linadi: bugun orqada qolinsa, ulush o'zi oshadi
  const pace = planPace(book, Math.max(1, plan.days - (progress.dayNumber - 1)))
  const task = dailyTask(
    pace,
    progress,
    newWordsToday(cards, book.id, startOfDay(Date.now())),
  )
  /*
   * Yuklama nazorati bilan KELISHUV: takror navbati katta bo'lsa dars
   * yangi so'zni kamroq beradi — reja ham shuni aytadi va tugma avval
   * takrorga olib boradi. Aks holda karta "18 ta yangi so'z" deb, dars
   * esa 2 tadan berib, bola ikki xil gap eshitardi.
   */
  const due = computeLanguageStats(cards, Date.now()).due
  const overloaded = newWordsBudget(due, LESSON_NEW_WORDS) < LESSON_NEW_WORDS
  // Tugma REJADAGI kitobning keyingi darsini ochadi, umumiy joriy darsni emas
  const nextUnitId =
    topicOrder === null
      ? null
      : nextUnitOfBook(buildUnits(cards, { minLevel: startingLevel, topicOrder }), book.id)

  return (
    <Panel data-home-card data-testid="plan-card" tone={task.done ? 'default' : 'brand'}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-bold">
          {progress.done ? '🎉 Kitob tugadi' : task.done ? '✅ Bugungi vazifa bajarildi' : '📌 Bugungi vazifa'}
        </h2>
        <Link to={PATHS.books} className="shrink-0 text-xs font-bold text-brand-700">
          Xarita ›
        </Link>
      </div>

      <p className="mt-0.5 text-sm text-ink-600">
        {book.title} · {progress.dayNumber}-kun / {plan.days}
      </p>

      {!progress.done && (
        <>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-sm font-bold">{task.newWords} ta yangi so‘z</span>
            <span className="text-xs font-bold text-ink-600">
              {task.doneWords}/{task.newWords}
            </span>
          </div>
          <div className="mt-1">
            <ProgressBar
              value={task.doneWords}
              max={Math.max(1, task.newWords)}
              label="Bugungi vazifa"
            />
          </div>
          <p className="mt-1.5 text-xs text-ink-600">
            {progress.behind > 0
              ? `${progress.behind} so‘z orqada — bugun biroz ko‘proq`
              : progress.ahead > 0
                ? `${progress.ahead} so‘z oldinda 🚀`
                : 'Rejada ketyapsiz'}
          </p>
          {overloaded && !task.done && (
            <p className="mt-2 rounded-xl bg-white/70 px-2.5 py-1.5 text-xs font-semibold text-ink-600" data-testid="plan-card-load">
              🧬 Takror navbatida {due} ta so‘z — bugun avval ular. Yangi so‘zlar kamroq beriladi,
              reja navbat kamaygach o‘zi tenglashadi.
            </p>
          )}
          {!task.done && (
            <LinkButton
              to={overloaded ? PATHS.review : nextUnitId ? PATHS.lessonById(nextUnitId) : PATHS.lesson}
              block
              size="lg"
              className="mt-3"
              data-testid="plan-card-start"
            >
              {overloaded
                ? `Avval takror · ${due} ta`
                : task.minDone
                  ? 'Davom etish'
                  : `Boshlash · kamida ${task.minWords} so‘z`}
            </LinkButton>
          )}
        </>
      )}
    </Panel>
  )
}
