/**
 * Ilova SIZ HAQINGIZDA nimani o'rgandi — moslashuv xulosalari.
 *
 * Har xulosa dalil bilan keladi: "19:00 da 91% to'g'ri javob" — shunchaki
 * "19:00 yaxshi" emas. Bola va ota-ona ilova nega shunday qarorga
 * kelganini ko'radi va unga ishonadi.
 */

/** Soat bo'yicha statistika: soat (0–23) → javoblar */
export type HourStats = Record<number, { answered: number; correct: number }>

/** Soat bo'yicha xulosa uchun eng kam javoblar */
export const MIN_HOUR_ANSWERS = 20

export interface BestHour {
  hour: number
  accuracy: number
  answered: number
}

/**
 * ENG YAXSHI VAQT — qaysi soatda eng aniq javob beriladi.
 *
 * Miya kunning har xil vaqtida har xil ishlaydi (sirkad ritm). Kimdir
 * ertalab, kimdir kechqurun yaxshiroq eslaydi. Ilova buni javoblardan
 * o'lchaydi va eslatmani shu soatga qo'yishni taklif qiladi.
 *
 * Kam javobli soatlar hisobga olinmaydi: 3 ta javobdan 3 tasi to'g'ri
 * bo'lgan soat "100%" bo'lib, boshqalarni yengib qo'yardi.
 */
export function bestStudyHour(stats: HourStats | undefined): BestHour | null {
  if (!stats) return null
  let best: BestHour | null = null

  for (const [key, value] of Object.entries(stats)) {
    if (value.answered < MIN_HOUR_ANSWERS) continue
    const accuracy = value.correct / value.answered
    if (
      !best ||
      accuracy > best.accuracy + 0.01 ||
      (Math.abs(accuracy - best.accuracy) <= 0.01 && value.answered > best.answered)
    ) {
      best = { hour: Number(key), accuracy, answered: value.answered }
    }
  }

  return best
}

/** Soat statistikasiga javob qo'shadi */
export function addHourAnswer(stats: HourStats | undefined, hour: number, correct: boolean): HourStats {
  const next: HourStats = { ...(stats ?? {}) }
  const current = next[hour] ?? { answered: 0, correct: 0 }
  next[hour] = { answered: current.answered + 1, correct: current.correct + (correct ? 1 : 0) }
  return next
}

/** Kunlik maqsad bo'yicha taklif */
export interface GoalSuggestion {
  direction: 'up' | 'down'
  /** Taklif qilinayotgan yangi maqsad */
  goal: number
  /** Dalil: oxirgi N kunning nechtasida */
  daysMet: number
  daysTotal: number
}

/** Taklif uchun kamida shuncha faol kun kerak */
const GOAL_WINDOW = 7

/**
 * KUNLIK MAQSADNI MOSLASH.
 *
 * Maqsad doim bajarilsa — u juda oson, o'sish to'xtaydi; deyarli hech
 * bajarilmasa — juda og'ir, bola o'zini yutqazgandek his qiladi va
 * tashlab ketadi. "Biroz qiyin" maqsad eng ko'p motivatsiya beradi
 * (Locke & Latham, maqsad qo'yish nazariyasi).
 *
 * Ilova O'ZI o'zgartirmaydi — taklif qiladi. Maqsad bolaniki.
 */
export function suggestDailyGoal(
  recentWordsPerDay: readonly number[],
  goal: number,
  options: { min?: number; max?: number; step?: number } = {},
): GoalSuggestion | null {
  const { min = 5, max = 50, step = 5 } = options
  const days = recentWordsPerDay.slice(-GOAL_WINDOW)
  if (days.length < GOAL_WINDOW) return null

  const active = days.filter((words) => words > 0)
  // Faol kunlar kam — maqsad haqida emas, odat haqida gap
  if (active.length < 4) return null

  const met = active.filter((words) => words >= goal).length
  const average = active.reduce((sum, words) => sum + words, 0) / active.length

  if (met >= active.length - 1 && average >= goal * 1.3 && goal + step <= max) {
    return { direction: 'up', goal: goal + step, daysMet: met, daysTotal: active.length }
  }
  if (met <= 1 && goal - step >= min) {
    return { direction: 'down', goal: goal - step, daysMet: met, daysTotal: active.length }
  }
  return null
}

/**
 * YUKLAMA NAZORATI — takror qarzi ko'p bo'lsa, yangi so'z kamroq.
 *
 * Har yangi so'z kelajakda ~6–8 marta takrorlanadi. Takror navbati
 * to'planib qolganda yana shuncha yangi so'z berilsa, navbat qor
 * ko'chkisidek o'sadi: bola har kuni ko'proq qarz bilan uchrashadi va
 * oxiri ilovani tashlaydi. Ilova sur'atni O'ZI sekinlatadi — lekin
 * hech qachon nolga tushirmaydi: har darsda kamida bitta yangi so'z
 * (o'sish hissi saqlansin).
 */
export function newWordsBudget(dueCount: number, base: number): number {
  if (dueCount <= 20) return base
  if (dueCount <= 40) return Math.max(1, base - 1)
  if (dueCount <= 80) return Math.max(1, base - 2)
  return 1
}

/**
 * OQIM (FLOW) — seans ichida qiyinlikni bolaga moslash.
 *
 * Csikszentmihalyi: diqqat eng yuqori bo'lgan holat — vazifa mahoratdan
 * BIROZ qiyin bo'lganda. Juda oson — zerikish, juda qiyin — xavotir.
 * Ilova oxirgi javoblarga qarab mashq turini ko'taradi yoki tushiradi:
 *  - oxirgi 3 tadan 2 tasi xato → bir pog'ona OSONROQ (tanib olish);
 *  - 5 ta ketma-ket to'g'ri → bir pog'ona QIYINROQ;
 *  - 8 ta ketma-ket to'g'ri → ikki pog'ona.
 *
 * Qaytaradi: mashq zinapoyasiga qo'shiladigan siljish (−1 … +2).
 */
export function flowOffset(recent: readonly boolean[]): number {
  const last3 = recent.slice(-3)
  if (last3.length >= 2 && last3.filter((correct) => !correct).length >= 2) return -1

  let streak = 0
  for (let i = recent.length - 1; i >= 0 && recent[i]; i -= 1) streak += 1
  if (streak >= 8) return 2
  if (streak >= 5) return 1
  return 0
}
