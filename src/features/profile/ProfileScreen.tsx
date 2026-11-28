import { Link } from 'react-router-dom'
import { formatDayMonth } from '@/lib/format'
import { PATHS } from '@/app/paths'
import { BadgeTile } from '@/components/ui/BadgeTile'
import { LanguageBadge } from '@/components/ui/LanguageBadge'
import { LANGUAGE_LIST } from '@/core/config/languages'
import { countPerfectWeeks, type ExamResult } from '@/core/db'
import { Panel } from '@/components/ui/Panel'
import { ProgressBar } from '@/components/ui/ProgressBar'
import {
  BADGES,
  levelTitle,
  MAX_STREAK_FREEZES,
  nextStreakTier,
  streakTier,
  type BadgeStats,
} from '@/core/gamification'
import { useProgress } from '@/hooks/useProgress'
import { WeakSpots } from './WeakSpots'
import { AdaptivePanel } from './AdaptivePanel'
import { HowItWorks } from './HowItWorks'
import { BackupPanel } from './BackupPanel'
import { InstallCard } from '@/components/ui/InstallCard'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { ReminderSettings } from './ReminderSettings'
import { useLiveQuery } from 'dexie-react-hooks'
import { getGlobalCardStats } from '@/core/db'
import { cn } from '@/lib/cn'

/**
 * Profil ekrani (TZ 6.5): statistika, nishonlar, daraja va sozlamalar.
 */
export function ProfileScreen() {
  const learningLanguage = useSettingsStore((s) => s.learningLanguage)
  const setLearningLanguage = useSettingsStore((s) => s.setLearningLanguage)
  const dailyGoalWords = useSettingsStore((s) => s.dailyGoalWords)
  const setDailyGoalWords = useSettingsStore((s) => s.setDailyGoalWords)
  const soundEnabled = useSettingsStore((s) => s.soundEnabled)
  const setSoundEnabled = useSettingsStore((s) => s.setSoundEnabled)
  const hapticsEnabled = useSettingsStore((s) => s.hapticsEnabled)
  const setHapticsEnabled = useSettingsStore((s) => s.setHapticsEnabled)

  const progress = useProgress()
  const cardStats = useLiveQuery(() => getGlobalCardStats(), [])

  // Nishonlar progressi uchun yig'ma ko'rsatkichlar
  const badgeStats: BadgeStats = {
    learnedWords: cardStats?.learned ?? 0,
    matureWords: cardStats?.mature ?? 0,
    currentStreak: progress?.streak.current ?? 0,
    longestStreak: progress?.longestStreak ?? 0,
    totalXp: progress?.profile.totalXp ?? 0,
    level: progress?.level.level ?? 1,
    totalAnswers: progress?.daily.answered ?? 0,
    perfectSessions: progress?.profile.perfectSessions ?? 0,
    bestCombo: progress?.profile.bestCombo ?? 0,
    perfectWeeks: countPerfectWeeks(progress?.profile.weeklyQuestClaims),
    secretWords: progress?.profile.secretWordWeeks?.length ?? 0,
    examsPassed: Object.keys(progress?.profile.examResults ?? {}).length,
  }

  const unlocked = new Set(progress?.profile.unlockedBadges ?? [])

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-extrabold">Profil</h1>

      {/* Daraja */}
      {progress && (
        <Panel>
          <div className="flex items-center gap-3">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-700 text-xl font-extrabold text-white">
              {progress.level.level}
            </div>
            <div className="flex-1">
              <p className="font-extrabold">{levelTitle(progress.level.level)}</p>
              <p className="text-sm text-ink-600">{progress.profile.totalXp} XP</p>
            </div>
          </div>
          <ProgressBar
            className="mt-3"
            value={progress.level.xpIntoLevel}
            max={progress.level.xpForNextLevel}
            label="Keyingi darajagacha progress"
          />
        </Panel>
      )}

      {/* Streak */}
      {progress && (
        <Panel>
          <h2 className="mb-3 font-bold">Ketma-ketlik</h2>
          <div className="grid grid-cols-3 gap-2 text-center">
            <Metric icon="🔥" value={progress.streak.current} label="Joriy" />
            <Metric icon="🏆" value={progress.longestStreak} label="Rekord" />
            <Metric
              icon="🧊"
              value={progress.profile.freezesAvailable}
              label={`Muzlatish (ko‘pi bilan ${MAX_STREAK_FREEZES})`}
            />
          </div>
          {/* Olov darajasi va KEYINGISI — "3 kundan keyin ⚡" (kutish) */}
          <p data-testid="streak-tier" className="mt-3 flex items-center justify-between text-sm">
            <span className="font-bold">
              {streakTier(progress.streak.current).emoji} {streakTier(progress.streak.current).name}
            </span>
            {nextStreakTier(progress.streak.current) && (
              <span className="text-ink-600">
                {nextStreakTier(progress.streak.current)!.emoji}{' '}
                {nextStreakTier(progress.streak.current)!.name} —{' '}
                {nextStreakTier(progress.streak.current)!.minDays - progress.streak.current} kundan
                keyin
              </span>
            )}
          </p>
          {progress.streak.atRisk && (
            <p className="mt-3 rounded-xl bg-flame-500/15 px-3 py-2 text-sm font-semibold text-flame-700">
              Bugun hali mashq qilmadingiz — ketma-ketlik uzilib qolishi mumkin.
            </p>
          )}
        </Panel>
      )}

      {/* Imtihonlar — nechta topshirilgan, o'rtacha natija */}
      {progress && Object.keys(progress.profile.examResults ?? {}).length > 0 && (
        <ExamsPanel results={progress.profile.examResults ?? {}} />
      )}

      {/* Ilova nimani o'rgandi va o'zini qanday sozladi */}
      <AdaptivePanel />

      <WeakSpots />

      {/* Nishonlar */}
      <section>
        <h2 className="mb-2 font-bold">
          Achievements
          <span className="ms-2 text-sm font-normal text-ink-600">
            nishonlar · {unlocked.size} / {BADGES.length}
          </span>
        </h2>
        <ul className="grid grid-cols-3 gap-2">
          {BADGES.map((badge) => (
            <BadgeTile
              key={badge.id}
              badge={badge}
              stats={badgeStats}
              isUnlocked={unlocked.has(badge.id)}
            />
          ))}
        </ul>
      </section>

      {/* Sozlamalar */}
      <Panel>
        <h2 className="mb-3 font-bold">O'rganilayotgan til</h2>
        <div className="flex gap-2">
          {LANGUAGE_LIST.map((lang) => (
            <button
              key={lang.code}
              type="button"
              onClick={() => setLearningLanguage(lang.code)}
              aria-pressed={learningLanguage === lang.code}
              className={cn(
                'tap-highlight-none flex-1 rounded-xl border-2 p-3 text-center transition-colors',
                learningLanguage === lang.code
                  ? 'border-brand-500 bg-brand-50'
                  : 'border-ink-300',
              )}
            >
              <LanguageBadge language={lang} className="mb-1" />
              <span className="block text-xs font-semibold">{lang.nativeName}</span>
            </button>
          ))}
        </div>
      </Panel>

      <Panel>
        <h2 className="mb-3 font-bold">Kunlik maqsad</h2>
        <div className="flex gap-2">
          {[10, 20, 30].map((goal) => (
            <button
              key={goal}
              type="button"
              onClick={() => setDailyGoalWords(goal)}
              aria-pressed={dailyGoalWords === goal}
              className={cn(
                'tap-highlight-none flex-1 rounded-xl border-2 p-3 font-bold transition-colors',
                dailyGoalWords === goal ? 'border-brand-500 bg-brand-50' : 'border-ink-300',
              )}
            >
              {goal} so'z
            </button>
          ))}
        </div>
      </Panel>

      <Panel>
        <label className="flex cursor-pointer items-center justify-between gap-4">
          <span>
            <span className="block font-bold">Javob tovushlari</span>
            <span className="text-sm text-ink-600">
              To'g'ri va xato javoblarda qisqa signal
            </span>
          </span>
          <input
            type="checkbox"
            checked={soundEnabled}
            onChange={(event) => setSoundEnabled(event.target.checked)}
            className="h-6 w-6 accent-brand-500"
          />
        </label>
      </Panel>

      <Panel>
        <label className="flex cursor-pointer items-center justify-between gap-4">
          <span>
            <span className="block font-bold">Tebranish</span>
            <span className="text-sm text-ink-600">
              To'g'ri javob va bayramlarda qisqa tebranish (telefonda)
            </span>
          </span>
          <input
            type="checkbox"
            checked={hapticsEnabled}
            onChange={(event) => setHapticsEnabled(event.target.checked)}
            className="h-6 w-6 accent-brand-500"
          />
        </label>
      </Panel>

      <ReminderSettings />

      <Panel>
        <Link
          to={PATHS.mnemonics}
          className="tap-highlight-none flex min-h-11 items-center justify-between gap-4"
        >
          <span>
            <span className="block font-bold">Assotsiatsiyalarim</span>
            <span className="text-sm text-ink-600">
              Esda saqlash uchun yozgan mnemonikalaringiz
            </span>
          </span>
          <span aria-hidden="true">💡</span>
        </Link>
      </Panel>

      <InstallCard />

      <HowItWorks />

      <BackupPanel seenWords={cardStats?.learned ?? 0} />
    </div>
  )
}

/** Bitta ko'rsatkich katakchasi */
/**
 * Topshirilgan yig'ma imtihonlar. O'rtacha — BIRINCHI urinishdagi
 * to'g'ri/jami: qayta topshirish yaxshilashi mumkin, lekin dastlabki
 * natija haqiqiy holatni ko'rsatadi.
 */
function ExamsPanel({ results }: { results: Record<string, ExamResult> }) {
  const entries = Object.entries(results).sort((a, b) => b[1].at - a[1].at)
  const correct = entries.reduce((sum, [, r]) => sum + r.correct, 0)
  const total = entries.reduce((sum, [, r]) => sum + r.total, 0)
  const average = total === 0 ? 0 : Math.round((correct / total) * 100)

  return (
    <Panel data-testid="exams-panel">
      <h2 className="mb-3 font-bold">Yig‘ma imtihonlar</h2>
      <div className="grid grid-cols-2 gap-2 text-center">
        <Metric icon="🏆" value={entries.length} label="Topshirilgan" />
        <Metric icon="🎯" value={average} label="O‘rtacha %" />
      </div>
      <ul className="mt-3 flex flex-col gap-1 text-sm">
        {entries.slice(0, 3).map(([unitId, r]) => (
          <li key={unitId} className="flex items-center justify-between">
            <span className="text-ink-600">{formatDayMonth(r.at)}</span>
            <Link to={PATHS.examById(unitId.includes(':') ? unitId.split(':')[1]! : unitId)} className="font-bold text-brand-700">
              {r.correct}/{r.total} · qayta topshirish →
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

function Metric({ icon, value, label }: { icon: string; value: number; label: string }) {
  return (
    <div className="rounded-xl bg-slate-50 p-2">
      <p className="text-xl" aria-hidden="true">
        {icon}
      </p>
      <p className="text-xl font-extrabold">{value}</p>
      <p className="text-[10px] text-ink-600">{label}</p>
    </div>
  )
}
