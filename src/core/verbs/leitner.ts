/**
 * Fe'l bo'yicha takror — LEITNER qutilari.
 *
 * Har fe'l 0–5 "quti"da. To'g'ri (xatosiz) o'tilsa keyingi qutiga
 * o'tadi va keyingi takror uzoqroqqa suriladi; xato bo'lsa 1-qutiga
 * qaytadi (0 ga emas — fe'l allaqachon tanish). Qutilar — bola uchun
 * KO'RINADIGAN mustahkamlik: "go — 4/5 ⭐".
 *
 * SM-2 o'rniga Leitner: fe'l uchta shakldan iborat butun birlik,
 * baho bitta — "xatosiz bildingmi?". Oddiy qoida bolaga ham tushunarli.
 */
export interface VerbProgress {
  /** 0 — hali o'rganilmagan … 5 — uzoq xotirada */
  box: number
  /** Keyingi takror vaqti (timestamp) */
  due: number
  /** Necha marta adashilgan */
  lapses: number
}

export const MAX_BOX = 5

/** Quti → keyingi takrorgacha kunlar (Ebbinghaus egri chizig'i bo'yicha) */
export const BOX_INTERVAL_DAYS = [0, 1, 3, 7, 16, 35] as const

const DAY_MS = 24 * 60 * 60 * 1000

/** Fe'l natijasi bo'yicha yangi holat */
export function gradeVerb(
  current: VerbProgress | undefined,
  correct: boolean,
  now: number,
  /**
   * Moslashuv: oraliq ko'paytuvchisi (`core/verbs/adaptive`). Faqat
   * 2-qutidan yuqorida — birinchi takrorlar o'rganish bosqichi.
   */
  modifier = 1,
): VerbProgress {
  const box = correct ? Math.min(MAX_BOX, (current?.box ?? 0) + 1) : 1
  const days = BOX_INTERVAL_DAYS[box]! * (box >= 2 ? modifier : 1)
  return {
    box,
    due: now + Math.round(days * DAY_MS),
    lapses: (current?.lapses ?? 0) + (correct ? 0 : 1),
  }
}

/** Takrorlash vaqti kelgan fe'llar (o'rganilgan — box ≥ 1) */
export function dueVerbs(progress: Readonly<Record<string, VerbProgress>>, now: number): string[] {
  return Object.entries(progress)
    .filter(([, state]) => state.box >= 1 && state.due <= now)
    .sort(([, a], [, b]) => a.box - b.box || a.due - b.due)
    .map(([base]) => base)
}

/**
 * Oila yulduzlari (0–3) — eng zaif fe'liga qarab:
 * hammasi kamida 1-qutida → ⭐, 3-qutida → ⭐⭐, 5-qutida → ⭐⭐⭐.
 *
 * Eng ZAIFIGA qarab, o'rtachaga emas: bitta fe'l unutilgan bo'lsa,
 * oila "mukammal" ko'rinmasligi kerak.
 */
export function familyStars(
  bases: readonly string[],
  progress: Readonly<Record<string, VerbProgress>>,
): number {
  if (bases.length === 0) return 0
  const weakest = Math.min(...bases.map((base) => progress[base]?.box ?? 0))
  if (weakest >= 5) return 3
  if (weakest >= 3) return 2
  if (weakest >= 1) return 1
  return 0
}
