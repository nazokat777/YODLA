import {
  addVerbAnswer,
  gradeVerb,
  VERB_MIN_RECALL_SAMPLES,
  type VerbErrorDiagnosis,
  type VerbExerciseKind,
} from '@/core/verbs'
import { addHourAnswer, appendRecall, tuneModifier } from '@/core/adaptive'
import type { AnswerVerdict } from '@/core/exercises'
import {
  applyStreakFreeze,
  awardFreezes,
  computeLongestStreak,
  computeStreak,
  DAILY_GOAL_BONUS_XP,
  levelFromXp,
  newlyUnlockedBadgeIds,
  PERFECT_SESSION_BONUS_XP,
  xpForAnswer,
  type BadgeStats,
  type ChestReward,
  MAX_STREAK_FREEZES,
  type StreakResult,
} from '@/core/gamification'
import { startOfDay } from '@/lib/date'
import { getGlobalCardStats } from './cards.repo'
import { db } from './db'
import { createProfile, type DailyStat, type GameId, type ProfileRecord } from './schema'

/** Bo'sh kunlik yozuv */
function createDailyStat(day: number): DailyStat {
  return { day, xp: 0, answered: 0, correct: 0, cardIds: [], goalBonusAwarded: false }
}

/**
 * Profilni o'qish; bo'lmasa yaratish.
 * Barcha o'zgartirishlar shu funksiyadan boshlanadi.
 */
export async function ensureProfile(): Promise<ProfileRecord> {
  return db.transaction('rw', db.profile, async () => {
    const existing = await db.profile.get('me')
    if (existing) return existing

    const fresh = createProfile()
    await db.profile.put(fresh)
    return fresh
  })
}

/** Bugungi kunlik yozuv (bo'lmasa — bo'sh nusxa, bazaga yozilmaydi) */
export async function getDailyStat(now: number = Date.now()): Promise<DailyStat> {
  const day = startOfDay(now)
  return (await db.dailyStats.get(day)) ?? createDailyStat(day)
}

/** Oxirgi N kunlik yozuvlar — grafik va statistika uchun */
export function getRecentDailyStats(count = 30): Promise<DailyStat[]> {
  return db.dailyStats.orderBy('day').reverse().limit(count).toArray()
}

/** Barcha faol kunlar (streak hisoblash uchun) */
async function getActiveDays(): Promise<number[]> {
  const stats = await db.dailyStats.toArray()
  // "Faol kun" — kamida bitta javob berilgan kun
  return stats.filter((stat) => stat.answered > 0).map((stat) => stat.day)
}

export interface RecordAnswerInput {
  cardId: string
  verdict: AnswerVerdict
  /** Foydalanuvchi tanlagan kunlik maqsad (so'z) */
  dailyGoalWords: number
  /**
   * Qo'shimcha XP (kombo bonusi).
   *
   * Alohida yozuv qilinmaydi, aynan shu tranzaksiyaga qo'shiladi: ikki
   * yozuv orasida ilova yopilsa bonus yo'qolardi.
   */
  bonusXp?: number
  now?: number
}

export interface RecordAnswerResult {
  /** Shu javob uchun berilgan XP (bonus bilan) */
  xpGained: number
  /** Kunlik maqsad AYNAN shu javob bilan bajarildimi */
  goalJustCompleted: boolean
  /**
   * BUGUNGI BIRINCHI G'ALABA — kunning birinchi to'g'ri javobi.
   *
   * Odat halqasi (cue → routine → reward): qaytib kelishning o'zi
   * darhol mukofotlanadi, kun oxirigacha kutilmaydi. Bonus = o'sha
   * javobning XP si (ya'ni ×2). Kunda bir marta, bazada belgilanadi.
   */
  firstWinOfDay: boolean
  daily: DailyStat
  totalXp: number
}

/**
 * Bitta javobni yozib qo'yish: XP, kunlik statistika, maqsad bonusi.
 *
 * `gradeCard` dan KEYIN chaqiriladi. Ikkalasi bitta tranzaksiyada emas,
 * chunki ular turli jadvallar va turli mas'uliyat: SRS jadvali buzilmasligi
 * geymifikatsiyadan muhimroq. Bu yozuv muvaffaqiyatsiz bo'lsa, foydalanuvchi
 * XP yo'qotadi, lekin takrorlash progressi saqlanib qoladi.
 */
export async function recordAnswer({
  cardId,
  verdict,
  dailyGoalWords,
  bonusXp = 0,
  now = Date.now(),
}: RecordAnswerInput): Promise<RecordAnswerResult> {
  const day = startOfDay(now)

  return db.transaction('rw', db.dailyStats, db.profile, async () => {
    const daily = (await db.dailyStats.get(day)) ?? createDailyStat(day)
    const profile = (await db.profile.get('me')) ?? createProfile()

    const baseXp = xpForAnswer(verdict)
    const wasGoalReached = daily.cardIds.length >= dailyGoalWords

    daily.answered += 1
    if (verdict !== 'wrong') daily.correct += 1
    if (!daily.cardIds.includes(cardId)) daily.cardIds.push(cardId)

    // Kunlik maqsad bonusi bir marta beriladi
    const goalJustCompleted =
      !wasGoalReached && !daily.goalBonusAwarded && daily.cardIds.length >= dailyGoalWords

    // Kunning birinchi to'g'ri javobi — qaytib kelganing uchun ×2
    const firstWinOfDay = verdict !== 'wrong' && !daily.firstWinAwarded
    if (firstWinOfDay) daily.firstWinAwarded = true

    const xpGained =
      baseXp +
      bonusXp +
      (goalJustCompleted ? DAILY_GOAL_BONUS_XP : 0) +
      (firstWinOfDay ? baseXp : 0)
    if (goalJustCompleted) daily.goalBonusAwarded = true

    daily.xp += xpGained
    profile.totalXp += xpGained
    // Moslashuv: qaysi soatda qanchalik aniq — eng yaxshi o'qish vaqti
    profile.adaptive = {
      ...profile.adaptive,
      hourStats: addHourAnswer(profile.adaptive?.hourStats, new Date(now).getHours(), verdict !== 'wrong'),
    }

    await db.dailyStats.put(daily)
    await db.profile.put(profile)

    return { xpGained, goalJustCompleted, firstWinOfDay, daily, totalXp: profile.totalXp }
  })
}

/**
 * Kunlik xizmat ko'rsatish — ilova ochilganda bir marta.
 *
 * Ikki ish qiladi:
 *  1. Kecha o'tkazib yuborilgan bo'lsa, muzlatish sarflab streakni saqlaydi.
 *  2. Streak 7 kunlik bosqichga yetgan bo'lsa, yangi muzlatish beradi.
 */
export async function runDailyMaintenance(now: number = Date.now()): Promise<ProfileRecord> {
  await ensureProfile()
  const activeDays = await getActiveDays()

  const updated = await db.transaction('rw', db.profile, async () => {
    const profile = (await db.profile.get('me')) ?? createProfile()

    const freeze = applyStreakFreeze({
      activeDays,
      frozenDays: profile.frozenDays,
      freezesAvailable: profile.freezesAvailable,
      now,
    })

    const streak = computeStreak({
      activeDays,
      frozenDays: freeze.frozenDays,
      now,
    })

    const award = awardFreezes(
      streak.current,
      freeze.freezesAvailable,
      profile.lastFreezeAwardedAtStreak,
    )

    const updated: ProfileRecord = {
      ...profile,
      frozenDays: freeze.frozenDays,
      freezesAvailable: award.freezesAvailable,
      lastFreezeAwardedAtStreak: award.lastAwardedAtStreak,
    }

    await db.profile.put(updated)
    return updated
  })

  /*
   * NISHONLARNI HAM QAYTA HISOBLAYMIZ.
   *
   * Ilgari nishonlar faqat `finalizeSession` da ochilardi — ya'ni dars
   * TUGATILGANDA. Bola darsni yarim tashlab ketsa (ilovani shunchaki
   * yopadi), sharti bajarilgan nishon ochilmasdan qolardi: profilda
   * "1 / 1" to'lgan, lekin KULRANG nishon turardi va bu buzuq
   * ko'rinardi. `syncBadges` idempotent, har ochilishda xavfsiz.
   */
  await refreshBadges(now)

  return updated
}

/**
 * Profil va bugungi kunga qo'shimcha XP yozadi. Berilgan XP ni qaytaradi.
 *
 * Seans yakunidagi bonuslar uchun: ular bitta javobga bog'liq emas,
 * shuning uchun `recordAnswer` ga sig'maydi.
 */
async function awardBonusXp(amount: number, now: number): Promise<number> {
  if (amount <= 0) return 0

  const day = startOfDay(now)

  return db.transaction('rw', db.dailyStats, db.profile, async () => {
    const daily = (await db.dailyStats.get(day)) ?? createDailyStat(day)
    const profile = (await db.profile.get('me')) ?? createProfile()

    daily.xp += amount
    profile.totalXp += amount

    await db.dailyStats.put(daily)
    await db.profile.put(profile)

    return amount
  })
}

/** Seans bitta ham xatosiz tugadi — nishon uchun sanaladi */
export async function recordPerfectSession(): Promise<void> {
  await db.transaction('rw', db.profile, async () => {
    const profile = (await db.profile.get('me')) ?? createProfile()
    await db.profile.put({ ...profile, perfectSessions: profile.perfectSessions + 1 })
  })
}

/**
 * Nishonlarni qayta hisoblash va yangi ochilganlarini qaytarish.
 *
 * Nishonlar SAQLANADI (`unlockedBadges`), lekin shart har safar qayta
 * tekshiriladi — shuning uchun keyinchalik qo'shilgan nishon ham eski
 * yutuqlar uchun ochiladi.
 */
/** Profildan hisoblanadigan nishon ko'rsatkichlari */
export type ProfileBadgeStats = 'totalXp' | 'level' | 'perfectSessions' | 'bestCombo' | 'perfectWeeks' | 'secretWords' | 'examsPassed'

/** 7/7 o'tkazilgan haftalar — haftalik sayohatning 7-pog'onasi olinganlar */
export function countPerfectWeeks(claims: Record<string, number[]> | undefined): number {
  return Object.values(claims ?? {}).filter((days) => days.includes(7)).length
}

export async function syncBadges(
  stats: Omit<BadgeStats, ProfileBadgeStats>,
  now: number = Date.now(),
): Promise<{ unlocked: string[]; newlyUnlocked: string[] }> {
  return db.transaction('rw', db.profile, async () => {
    const profile = (await db.profile.get('me')) ?? createProfile()

    const full: BadgeStats = {
      ...stats,
      totalXp: profile.totalXp,
      level: levelFromXp(profile.totalXp).level,
      perfectSessions: profile.perfectSessions,
      bestCombo: profile.bestCombo ?? 0,
      perfectWeeks: countPerfectWeeks(profile.weeklyQuestClaims),
      secretWords: profile.secretWordWeeks?.length ?? 0,
      examsPassed: Object.keys(profile.examResults ?? {}).length,
    }

    const newly = newlyUnlockedBadgeIds(full, profile.unlockedBadges)
    if (newly.length === 0) {
      return { unlocked: profile.unlockedBadges, newlyUnlocked: [] }
    }

    const unlocked = [...profile.unlockedBadges, ...newly]
    const badgeUnlockedAt = { ...profile.badgeUnlockedAt }
    for (const id of newly) badgeUnlockedAt[id] = now

    await db.profile.put({ ...profile, unlockedBadges: unlocked, badgeUnlockedAt })
    return { unlocked, newlyUnlocked: newly }
  })
}

export interface FinalizeSessionInput {
  /** Seansda berilgan javoblar soni */
  answered: number
  /** Xato javoblar soni */
  wrong: number
  /**
   * Benuqsonlik sanalishi mumkinmi (sukut — ha).
   *
   * `false` — imtihonning "xatolar ustida ishlash" bosqichi: u faqat
   * ADASHILGAN so'zlardan iborat, shuning uchun uni xatosiz tugatish
   * "benuqson seans" emas — bola imtihonda allaqachon xato qilgan.
   */
  perfectEligible?: boolean
  now?: number
}

/**
 * Hozirgi progressdan nishonlarni qayta hisoblaydi.
 *
 * Kerakli sonlarni uch manbadan yig'adi (kartalar, kunlik statistika,
 * profil) — chaqiruvchi ularning hammasini bilishi shart emas.
 */
export async function refreshBadges(
  now: number = Date.now(),
): Promise<{ newlyUnlocked: string[] }> {
  const cards = await getGlobalCardStats()
  const snapshot = await getProgressSnapshot(now)

  return syncBadges(
    {
      learnedWords: cards.learned,
      matureWords: cards.mature,
      currentStreak: snapshot.streak.current,
      longestStreak: snapshot.longestStreak,
      totalAnswers: snapshot.daily.answered,
    },
    now,
  )
}

/**
 * Seans yakuni: benuqson seansni belgilash va nishonlarni qayta hisoblash.
 *
 * Komponent o'rniga shu yerda yig'ilgan, chunki bu bir necha manbadan
 * (kartalar, kunlik statistika, profil) ma'lumot talab qiladi va UI ularning
 * hammasini bilishi shart emas.
 */
export async function finalizeSession({
  answered,
  wrong,
  perfectEligible = true,
  now = Date.now(),
}: FinalizeSessionInput): Promise<{ newlyUnlocked: string[]; perfectBonusXp: number }> {
  // Benuqson seans: nishon uchun sanaladi VA XP bonusi beriladi.
  // 15 — kunlik maqsad bonusidan (20) kichik: kunlik odat
  // benuqsonlikdan muhimroq.
  const isPerfect = perfectEligible && answered > 0 && wrong === 0
  let perfectBonusXp = 0

  if (isPerfect) {
    await recordPerfectSession()
    perfectBonusXp = await awardBonusXp(PERFECT_SESSION_BONUS_XP, now)
  }

  const { newlyUnlocked } = await refreshBadges(now)

  return { newlyUnlocked, perfectBonusXp }
}

/** Bosh ekran va profil uchun yig'ma ko'rsatkichlar */
/**
 * Berilgan kundan boshlab kunlik statistikalar.
 *
 * Haftalik diagramma va liga uchun: `ProgressSnapshot` faqat BUGUNGI
 * kunni beradi, diagramma esa oxirgi 7 kunni talab qiladi.
 */
export async function getDailyStatsSince(from: number): Promise<DailyStat[]> {
  return db.dailyStats.where('day').aboveOrEqual(from).toArray()
}

export interface ProgressSnapshot {
  profile: ProfileRecord
  daily: DailyStat
  streak: StreakResult
  longestStreak: number
  level: ReturnType<typeof levelFromXp>
}

export async function getProgressSnapshot(now: number = Date.now()): Promise<ProgressSnapshot> {
  const profile = (await db.profile.get('me')) ?? createProfile()
  const daily = await getDailyStat(now)
  const activeDays = await getActiveDays()

  return {
    profile,
    daily,
    streak: computeStreak({ activeDays, frozenDays: profile.frozenDays, now }),
    longestStreak: computeLongestStreak(activeDays, profile.frozenDays),
    level: levelFromXp(profile.totalXp),
  }
}


/**
 * O'yin natijasini saqlaydi. Umrbod rekord YANGI bo'lsagina yoziladi
 * va shu qaytariladi; kunlik eng yaxshi natija esa har safar
 * yangilanadi (kunlik chaqiriq uchun).
 *
 * Qaytarilgan qiymat ekranda "yangi rekord!" deb nishonlash uchun:
 * uni chaqiruvchi o'zi hisoblasa, eski qiymatni oldindan o'qib olishi
 * kerak bo'lardi va ikki foydalanuvchi harakati orasida u eskirishi
 * mumkin edi.
 */
export async function saveGameBest(
  game: GameId,
  score: number,
  now: number = Date.now(),
): Promise<boolean> {
  const day = startOfDay(now)

  return db.transaction('rw', db.profile, db.dailyStats, async () => {
    const daily = (await db.dailyStats.get(day)) ?? createDailyStat(day)
    if (score > (daily.gameBests?.[game] ?? 0)) {
      daily.gameBests = { ...daily.gameBests, [game]: score }
      await db.dailyStats.put(daily)
    }

    const profile = await ensureProfile()
    const previous = profile.gameBests?.[game] ?? 0

    if (score <= previous) return false

    await db.profile.update('me', {
      gameBests: { ...profile.gameBests, [game]: score },
    })

    return true
  })
}

/**
 * Dars TO'LIQ tugadi — kunlik hisobga yoziladi.
 *
 * `finalizeSession` dan alohida: u har seansda (takrorlash, o'yin
 * emas — SessionRunner) chaqiriladi, bu esa faqat DARS yakunida.
 * Kunlik chaqiriq "bitta darsni o'zlashtir" aynan shuni sanaydi.
 */
export async function recordLessonCompleted(now: number = Date.now()): Promise<void> {
  const day = startOfDay(now)

  await db.transaction('rw', db.dailyStats, async () => {
    const daily = (await db.dailyStats.get(day)) ?? createDailyStat(day)
    daily.lessonsCompleted = (daily.lessonsCompleted ?? 0) + 1
    await db.dailyStats.put(daily)
  })
}

/**
 * Kunlik chaqiriq bonusini beradi. Bir kunda BIR MARTA.
 *
 * Qaytaradi: bonus aynan shu chaqiruvda berildimi. Bu yerda tekshirish
 * shart: ekranda "bajarildi" deb turgan chaqiriq uchun XP haqiqatan
 * yozilmasa, foydalanuvchi va'da qilingan mukofotni olmagan bo'lardi.
 */
export async function claimChallengeBonus(
  bonusXp: number,
  now: number = Date.now(),
): Promise<boolean> {
  const day = startOfDay(now)

  return db.transaction('rw', db.dailyStats, db.profile, async () => {
    const daily = (await db.dailyStats.get(day)) ?? createDailyStat(day)
    if (daily.challengeBonusAwarded) return false

    const profile = (await db.profile.get('me')) ?? createProfile()
    daily.challengeBonusAwarded = true
    daily.xp += bonusXp
    profile.totalXp += bonusXp

    await db.dailyStats.put(daily)
    await db.profile.put(profile)

    return true
  })
}

/**
 * Sirli sandiq mukofotini HAQIQATAN yozadi.
 *
 * Ekranda ko'rsatilgan har mukofot bazaga tushishi shart — aks holda
 * u yolg'on bo'lardi (kunlik chaqiriq bonusi bilan bir marta shunday
 * bo'lgan). Maqtov hech nimani yozmaydi — u so'zning o'zi.
 */
export async function applyChestReward(reward: ChestReward, now: number = Date.now()): Promise<void> {
  if (reward.kind === 'xp') {
    await awardBonusXp(reward.amount, now)
    return
  }

  if (reward.kind === 'freeze') {
    await db.transaction('rw', db.profile, async () => {
      const profile = (await db.profile.get('me')) ?? createProfile()
      await db.profile.put({
        ...profile,
        freezesAvailable: Math.min(MAX_STREAK_FREEZES, profile.freezesAvailable + 1),
      })
    })
  }
}

/**
 * Haftalik sayohat pog'onasini oladi — hafta ichida BIR MARTA.
 *
 * Qaytaradi: aynan shu chaqiruvda berildimi. Bosilganda XP haqiqatan
 * yoziladi; qayta bosish hech nima bermaydi.
 */
export async function claimWeeklyMilestone(
  key: string,
  days: number,
  xp: number,
  now: number = Date.now(),
): Promise<boolean> {
  return db.transaction('rw', db.profile, db.dailyStats, async () => {
    const profile = (await db.profile.get('me')) ?? createProfile()
    const claimed = profile.weeklyQuestClaims?.[key] ?? []
    if (claimed.includes(days)) return false

    await db.profile.put({
      ...profile,
      weeklyQuestClaims: { ...profile.weeklyQuestClaims, [key]: [...claimed, days] },
    })
    await awardBonusXp(xp, now)
    return true
  })
}

/**
 * Olov darajasi nishonlandi deb belgilaydi. Qaytaradi: aynan hozir
 * belgilandimi (ya'ni bayramni ko'rsatish kerakmi).
 *
 * Bayram BIR MARTA: har ochilishda "Uchqun darajasiga chiqding!" deb
 * turishi uni qadrsizlantirardi.
 */
export async function markStreakTierCelebrated(minDays: number): Promise<boolean> {
  return db.transaction('rw', db.profile, async () => {
    const profile = (await db.profile.get('me')) ?? createProfile()
    const done = profile.celebratedStreakTiers ?? []
    if (done.includes(minDays)) return false

    await db.profile.put({ ...profile, celebratedStreakTiers: [...done, minDays] })
    return true
  })
}

/** Yo'ldosh bosqichi nishonlandi — bir marta. Qaytaradi: hozir belgilandimi */
export async function markCompanionStageCelebrated(minWords: number): Promise<boolean> {
  return db.transaction('rw', db.profile, async () => {
    const profile = (await db.profile.get('me')) ?? createProfile()
    const done = profile.celebratedCompanionStages ?? []
    if (done.includes(minWords)) return false

    await db.profile.put({ ...profile, celebratedCompanionStages: [...done, minWords] })
    return true
  })
}

/** Seansdagi eng uzun kombo profil rekordidan oshsa — yoziladi */
export async function recordBestCombo(combo: number): Promise<void> {
  if (combo <= 0) return
  await db.transaction('rw', db.profile, async () => {
    const profile = (await db.profile.get('me')) ?? createProfile()
    if (combo <= (profile.bestCombo ?? 0)) return
    await db.profile.put({ ...profile, bestCombo: combo })
  })
}

/**
 * Sehrli so'z topildi — haftada BIR marta. Bonus XP shu yerda yoziladi.
 * Qaytaradi: aynan hozir topildimi.
 */
export async function claimSecretWord(week: string, bonusXp: number, now: number = Date.now()): Promise<boolean> {
  return db.transaction('rw', db.profile, db.dailyStats, async () => {
    const profile = (await db.profile.get('me')) ?? createProfile()
    const weeks = profile.secretWordWeeks ?? []
    if (weeks.includes(week)) return false
    await db.profile.put({ ...profile, secretWordWeeks: [...weeks, week] })
    await awardBonusXp(bonusXp, now)
    return true
  })
}

/** Imtihon topshirilganda beriladigan bonus XP (savollar XP dan tashqari) */
export const EXAM_BONUS_XP = 40

/**
 * Yig'ma imtihon TOPSHIRILDI — natija yoziladi va bonus beriladi.
 *
 * Qayta topshirilsa natija yangilanadi, lekin bonus faqat BIRINCHI
 * marta: aks holda bitta oson imtihonni qayta-qayta topshirib XP
 * yig'ish mumkin bo'lardi. Qaytaradi: aynan hozir berilgan bonus.
 */
export async function recordExamPassed(
  unitId: string,
  result: { correct: number; total: number },
  now: number = Date.now(),
): Promise<{ bonusXp: number; newBadges: string[] }> {
  const isFirst = await db.transaction('rw', db.profile, async () => {
    const profile = (await db.profile.get('me')) ?? createProfile()
    const results = profile.examResults ?? {}
    const first = !(unitId in results)
    await db.profile.put({
      ...profile,
      examResults: { ...results, [unitId]: { at: now, ...result } },
    })
    return first
  })

  const bonusXp = isFirst ? await awardBonusXp(EXAM_BONUS_XP, now) : 0
  // "Exam Ace" nishoni imtihon yozilgandan KEYIN hisoblanadi — seans
  // yakunidagi `finalizeSession` bundan oldin o'tib ketgan
  const { newlyUnlocked } = await refreshBadges(now)
  return { bonusXp, newBadges: newlyUnlocked }
}

/** O'quv rejasi kaliti: `ar:qiroat-1-kitob` */
export function planKey(language: string, bookId: string): string {
  return `${language}:${bookId}`
}

/**
 * Kitob uchun reja belgilanadi (yoki muddati o'zgartiriladi).
 *
 * `learnedAtStart` chaqiruvchidan keladi: reja O'SHA lahzadagi
 * holatdan sanaydi, aks holda ilgari o'rganilgan so'zlar "bugungi ish"
 * bo'lib ko'rinardi.
 */
export async function saveStudyPlan(
  key: string,
  plan: { bookId: string; days: number; learnedAtStart: number },
  now: number = Date.now(),
): Promise<void> {
  await db.transaction('rw', db.profile, async () => {
    const profile = (await db.profile.get('me')) ?? createProfile()
    const plans = profile.studyPlans ?? {}
    // Muddat o'zgarsa boshlanish sanasi SAQLANADI: aks holda "3-kun"
    // dan yana "1-kun" ga tushib, bola yo'qotgandek his qilardi
    const existing = plans[key]
    await db.profile.put({
      ...profile,
      studyPlans: {
        ...plans,
        [key]: {
          bookId: plan.bookId,
          days: plan.days,
          startedAt: existing?.startedAt ?? startOfDay(now),
          learnedAtStart: existing?.learnedAtStart ?? plan.learnedAtStart,
        },
      },
    })
  })
}

/** Rejani bekor qiladi */
export async function removeStudyPlan(key: string): Promise<void> {
  await db.transaction('rw', db.profile, async () => {
    const profile = (await db.profile.get('me')) ?? createProfile()
    const plans = { ...(profile.studyPlans ?? {}) }
    delete plans[key]
    await db.profile.put({ ...profile, studyPlans: plans })
  })
}

/** Faol eslash seansi tugadi — Mnemonika chek-ro'yxati uchun */
export async function recordActiveRecallSession(now: number = Date.now()): Promise<void> {
  const day = startOfDay(now)

  await db.transaction('rw', db.dailyStats, async () => {
    const daily = (await db.dailyStats.get(day)) ?? createDailyStat(day)
    daily.activeRecallSessions = (daily.activeRecallSessions ?? 0) + 1
    await db.dailyStats.put(daily)
  })
}

/**
 * Noto'g'ri fe'llar darsi natijasi — har fe'l uchun BIR baho:
 * darsda bitta ham xato bo'lmasa — keyingi quti, aks holda 1-quti.
 */
export async function saveVerbResults(
  results: ReadonlyArray<{
    base: string
    correct: boolean
    /**
     * Haqiqiy XOTIRA SINOVI edimi — fe'l o'rganilgan va takror vaqti
     * kelgan. Faqat shular eslash darajasini o'lchaydi (moslashuv).
     */
    measured?: boolean
  }>,
  now: number = Date.now(),
): Promise<void> {
  await db.transaction('rw', db.profile, async () => {
    const profile = (await db.profile.get('me')) ?? createProfile()
    const progress = { ...(profile.irregularVerbs ?? {}) }
    const stats = profile.verbStats ?? {}
    const modifier = stats.intervalModifier ?? 1

    let recallLog = stats.recallLog ?? []
    for (const { base, correct, measured } of results) {
      progress[base] = gradeVerb(progress[base], correct, now, modifier)
      if (measured) recallLog = appendRecall(recallLog, correct)
    }

    await db.profile.put({
      ...profile,
      irregularVerbs: progress,
      verbStats: {
        ...stats,
        recallLog,
        // Fe'llar soni oz — kamroq sinov bilan sozlanadi
        intervalModifier: tuneModifier(recallLog, modifier, VERB_MIN_RECALL_SAMPLES),
      },
    })
  })
}

/** Fe'l mashqiga javob — murabbiy statistikasi (xato tashxisi bilan) */
export async function recordVerbAnswer(
  kind: VerbExerciseKind,
  diagnosis: VerbErrorDiagnosis | null,
  verbBase: string,
  given?: string,
): Promise<void> {
  await db.transaction('rw', db.profile, async () => {
    const profile = (await db.profile.get('me')) ?? createProfile()
    await db.profile.put({
      ...profile,
      verbStats: addVerbAnswer(profile.verbStats, kind, diagnosis, verbBase, given),
    })
  })
}
