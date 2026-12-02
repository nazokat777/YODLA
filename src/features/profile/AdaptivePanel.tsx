import { useLiveQuery } from 'dexie-react-hooks'
import { Button } from '@/components/ui/Button'
import { Panel } from '@/components/ui/Panel'
import {
  bestStudyHour,
  measuredRetention,
  newWordsBudget,
  MIN_RECALL_SAMPLES,
  suggestDailyGoal,
  TARGET_RETENTION,
} from '@/core/adaptive'
import { computeLanguageStats, db, getAllCards, getDailyStatsSince } from '@/core/db'
import { addDays, startOfDay } from '@/lib/date'
import { formatDayMonth } from '@/lib/format'
import { LESSON_NEW_WORDS } from '@/core/lesson/order'
import { useSettingsStore } from '@/stores/useSettingsStore'

/** Foiz: 0.913 → "91%" */
const percent = (value: number) => `${Math.round(value * 100)}%`

/** "19:00" */
const hourLabel = (hour: number) => `${String(hour).padStart(2, '0')}:00`

/**
 * ILOVA SIZGA MOSLASHDI — o'zini o'zi rivojlantiruvchi dvigatel hisoboti.
 *
 * Ilova har javobdan o'rganadi va o'zini sozlaydi:
 *  1. Takror oraliqlari — haqiqiy eslash darajangizga qarab (avtomatik);
 *  2. Eng yaxshi o'qish vaqti — eslatma soatini taklif qiladi;
 *  3. Kunlik maqsad — juda oson/og'ir bo'lsa, o'zgartirishni taklif qiladi;
 *
 * Har xulosa DALIL bilan: nima o'lchandi, qanday qaror qilindi. Ilova
 * "sehrli qora quti" emas — bola va ota-ona nega shunday ekanini ko'radi.
 */
export function AdaptivePanel() {
  const dailyGoalWords = useSettingsStore((s) => s.dailyGoalWords)
  const setDailyGoalWords = useSettingsStore((s) => s.setDailyGoalWords)
  const reminderHour = useSettingsStore((s) => s.reminderHour)
  const setReminderHour = useSettingsStore((s) => s.setReminderHour)

  const learningLanguage = useSettingsStore((s) => s.learningLanguage)

  const data = useLiveQuery(async () => {
    const now = Date.now()
    const [profile, recent, cards] = await Promise.all([
      db.profile.get('me'),
      getDailyStatsSince(addDays(startOfDay(now), -6)),
      learningLanguage ? getAllCards(learningLanguage) : Promise.resolve([]),
    ])
    const due = computeLanguageStats(cards, now).due
    const byDay = new Map(recent.map((stat) => [startOfDay(stat.day), stat.cardIds.length]))
    const week = Array.from({ length: 7 }, (_, offset) =>
      byDay.get(addDays(startOfDay(now), offset - 6)) ?? 0,
    )
    return { adaptive: profile?.adaptive, week, due }
  }, [learningLanguage])

  if (!data) return null

  const log = data.adaptive?.recallLog ?? []
  const retention = measuredRetention(log)
  const modifier = data.adaptive?.intervalModifier ?? 1
  const lastChange = data.adaptive?.modifierHistory?.at(-1)
  const best = bestStudyHour(data.adaptive?.hourStats)
  const goal = suggestDailyGoal(data.week, dailyGoalWords)

  return (
    <Panel data-testid="adaptive-panel">
      <h2 className="font-bold">🧬 Ilova sizga moslashmoqda</h2>
      <p className="mt-0.5 text-xs text-ink-600">
        Har javobingizdan o‘rganadi va o‘zini sozlaydi — sizning xotirangiz, sizning vaqtingiz,
        sizning sur’atingiz.
      </p>

      <ul className="mt-3 flex flex-col gap-2.5 text-sm">
        {/* 1. Takror oraliqlari */}
        <li className="rounded-xl bg-brand-50 px-3 py-2" data-testid="adaptive-retention">
          <p className="font-bold">📅 Takror oraliqlari</p>
          {log.length < MIN_RECALL_SAMPLES ? (
            <p className="text-xs text-ink-600">
              O‘lchanmoqda: {log.length}/{MIN_RECALL_SAMPLES} takror. Yetarli bo‘lgach, oraliqlar
              sizning eslash darajangizga moslanadi.
            </p>
          ) : (
            <p className="text-xs text-ink-600">
              Siz takrorda <b>{percent(retention ?? 0)}</b> so‘zni eslayapsiz (maqsad{' '}
              {percent(TARGET_RETENTION)}).{' '}
              {modifier > 1.01
                ? `Shuning uchun oraliqlar ${percent(modifier - 1)} uzaytirildi — bilgan so‘zingizga vaqt sarflamaysiz.`
                : modifier < 0.99
                  ? `Shuning uchun oraliqlar ${percent(1 - modifier)} qisqartirildi — so‘z unutilmasdan oldin qaytadi.`
                  : 'Oraliqlar aynan sizga mos — o‘zgartirish kerak emas.'}
              {lastChange && (
                <span className="block">
                  Oxirgi sozlash: {formatDayMonth(lastChange.at)}, ×{lastChange.value}.
                </span>
              )}
            </p>
          )}
        </li>

        {/* 2. Eng yaxshi vaqt */}
        <li className="rounded-xl bg-ink-300/15 px-3 py-2" data-testid="adaptive-hour">
          <p className="font-bold">⏰ Eng yaxshi vaqtingiz</p>
          {best ? (
            <>
              <p className="text-xs text-ink-600">
                {hourLabel(best.hour)} da eng aniq javob berasiz — {percent(best.accuracy)} (
                {best.answered} ta javob).
              </p>
              {reminderHour !== best.hour && (
                <Button
                  size="sm"
                  variant="secondary"
                  className="mt-1.5"
                  onClick={() => setReminderHour(best.hour)}
                  data-testid="adaptive-hour-apply"
                >
                  Eslatmani {hourLabel(best.hour)} ga qo‘yish
                </Button>
              )}
            </>
          ) : (
            <p className="text-xs text-ink-600">
              O‘lchanmoqda — turli vaqtda mashq qilsangiz, ilova qaysi soatda miyangiz eng yaxshi
              ishlashini topadi.
            </p>
          )}
        </li>

        {/* Yuklama nazorati — faqat ishlayotgan bo'lsa */}
        {newWordsBudget(data.due, LESSON_NEW_WORDS) < LESSON_NEW_WORDS && (
          <li className="rounded-xl bg-flame-500/10 px-3 py-2" data-testid="adaptive-load">
            <p className="font-bold">⚖️ Yuklama nazorati</p>
            <p className="text-xs text-ink-600">
              Takror navbatida {data.due} ta so‘z — shuning uchun darsda{' '}
              {newWordsBudget(data.due, LESSON_NEW_WORDS)} ta yangi so‘z (odatda{' '}
              {LESSON_NEW_WORDS}). Navbat kamaygach, sur’at o‘zi tiklanadi.
            </p>
          </li>
        )}

        {/* 3. Kunlik maqsad */}
        {goal && (
          <li className="rounded-xl bg-flame-500/10 px-3 py-2" data-testid="adaptive-goal">
            <p className="font-bold">🎯 Kunlik maqsad</p>
            <p className="text-xs text-ink-600">
              {goal.direction === 'up'
                ? `Oxirgi ${goal.daysTotal} faol kunning ${goal.daysMet} tasida maqsadni oshirib bajardingiz — siz bunga tayyorsiz.`
                : `Oxirgi ${goal.daysTotal} faol kunda maqsad ${goal.daysMet} marta bajarildi — biroz kichikroq maqsad zanjirni saqlaydi.`}
            </p>
            <Button
              size="sm"
              variant="secondary"
              className="mt-1.5"
              onClick={() => setDailyGoalWords(goal.goal)}
              data-testid="adaptive-goal-apply"
            >
              Maqsadni {goal.goal} so‘zga {goal.direction === 'up' ? 'oshirish' : 'tushirish'}
            </Button>
          </li>
        )}

      </ul>
    </Panel>
  )
}
