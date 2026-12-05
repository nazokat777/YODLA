import type { IrregularVerb } from '@/content/irregularVerbs'
import { exerciseOfKind, formOf, isCorrectForm, regularized, type VerbExercise } from './exercises'

/**
 * O'ZINI O'ZI RIVOJLANTIRUVCHI FE'L MURABBIYI.
 *
 * Oddiy ilova "to'g'ri/xato" ni sanaydi. Bu yerda har xato TASHXIS
 * qilinadi — QANDAY xato ekani muhim, chunki har birining davosi boshqa:
 *
 *  - overregularize — "-ed" qo'shish (goed, buyed). Eng tabiiy xato:
 *    miya qoidani hamma joyga yoyadi. Davo: tuzoqli savollar va
 *    "bu fe'l -ed olmaydi" eslatmasi.
 *  - form-swap — 2- va 3-shaklni almashtirish (gone o'rniga went).
 *    Davo: uchala shaklni tartib bilan yig'ish (triplet) ko'proq.
 *  - base-form — o'tgan zamonga 1-shaklni qo'yish (go).
 *  - other-verb — boshqa fe'lning shakli (buy → brought). Ilova bu
 *    JUFTNI eslab qoladi va keyin ularni yonma-yon so'raydi
 *    (kontrast — o'xshashlarni farqlashning eng kuchli usuli).
 *  - meaning — ma'noni bilmaslik.
 *  - spelling — yozishda kichik xato (thougth).
 *
 * Ilova shu ma'lumotdan o'zini sozlaydi: odatiy xatoga qarshi eslatma,
 * eng qiyin mashq turiga qo'shimcha mashq, adashtiriladigan juftlarga
 * kontrast savol va takror oraliqlarini eslash darajasiga moslash.
 */
export type VerbErrorType =
  | 'overregularize'
  | 'form-swap'
  | 'base-form'
  | 'other-verb'
  | 'meaning'
  | 'spelling'

export type VerbExerciseKind = VerbExercise['kind']

/** Saqlanadigan statistika (`profile.verbStats`) */
export interface VerbAdaptiveStats {
  /** Xato turi → necha marta */
  errors?: Partial<Record<VerbErrorType, number>>
  /** Mashq turi → javoblar */
  kinds?: Partial<Record<VerbExerciseKind, { answered: number; correct: number }>>
  /** "buy>bring" — buy so'ralganda bring ning shakli tanlangan; necha marta */
  confusions?: Record<string, number>
  /** Muddati kelgan takrorlar natijasi (1/0) — oraliqlarni sozlash uchun */
  recallLog?: number[]
  /** Leitner oraliqlari ko'paytuvchisi (1 — standart) */
  intervalModifier?: number
  /**
   * Har xato turidan bolaning O'Z oxirgi xatolari ("go → goed") — panelda
   * umumiy misol emas, uning shaxsiy xatosi ko'rsatiladi. Har turdan 3 ta.
   */
  examples?: Partial<Record<VerbErrorType, string[]>>
}

/** Ikki so'z orasidagi tahrir masofasi — yozishdagi kichik xatoni aniqlash */
function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i += 1) {
    let previous = row[0]!
    row[0] = i
    for (let j = 1; j <= b.length; j += 1) {
      const current = row[j]!
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1))
      previous = current
    }
  }
  return row[b.length]!
}

/** Xato tashxisi (`null` — javob to'g'ri yoki tashxis qo'yib bo'lmaydi) */
export interface VerbErrorDiagnosis {
  type: VerbErrorType
  /** other-verb bo'lsa — qaysi fe'l bilan adashtirildi */
  confusedWith?: string
}

/**
 * Xatoni tashxislash.
 *
 * `answer` — VerbExerciseView qaytargan matn: variant, yozilgan so'z yoki
 * triplet uchun "1 2 3" (bo'shliq bilan).
 */
export function diagnoseVerbError(
  exercise: VerbExercise,
  answer: string,
  pool: readonly IrregularVerb[],
): VerbErrorDiagnosis | null {
  const verb = exercise.verb
  const given = answer.trim().toLowerCase()
  /*
   * "-ed" shakl ba'zan HAQIQIY shakl: show → showed. Unda uni tanlash
   * "-ed odati" emas (o'lchandi — jonli tekshiruvda shunday noto'g'ri
   * tashxis chiqqan), balki 2-/3-shaklni almashtirish.
   */
  const fakeEd = regularized(verb.base)
  const edIsReal = [verb.past, verb.participle].some((form) => form.split('/').includes(fakeEd))

  if (exercise.kind === 'meaning') return given === exercise.correct ? null : { type: 'meaning' }

  if (exercise.kind === 'triplet') {
    const tokens = given.split(/\s+/)
    if (tokens.join(' ') === exercise.answer.join(' ').toLowerCase()) return null
    // -ed tuzoq plitkasi tanlangan — aks holda shakllar tartibi chalkashgan
    return { type: !edIsReal && tokens.includes(fakeEd) ? 'overregularize' : 'form-swap' }
  }

  const expected = exercise.kind === 'cloze' ? verb.past : formOf(verb, exercise.ask)
  if (isCorrectForm(expected, given)) return null

  // -ed: aniq "to'g'rilangan" shakl (goed, buyed)
  if (!edIsReal && given === fakeEd) return { type: 'overregularize' }

  const askedPast = exercise.kind === 'cloze' || exercise.ask === 'past'
  const otherForm = askedPast ? verb.participle : verb.past
  if (otherForm !== expected && isCorrectForm(otherForm, given)) return { type: 'form-swap' }

  if (given === verb.base) return { type: 'base-form' }

  const other = pool.find(
    (candidate) =>
      candidate.base !== verb.base &&
      (isCorrectForm(candidate.past, given) || candidate.participle === given || candidate.base === given),
  )
  if (other) return { type: 'other-verb', confusedWith: other.base }

  // Yozishda fe'l + ed ning boshqa ko'rinishi: "taked", "drinked"
  if (!edIsReal && given.endsWith('ed') && given.startsWith(verb.base.slice(0, 2))) {
    return { type: 'overregularize' }
  }

  if (exercise.kind === 'type' && editDistance(given, expected.split('/')[0]!) <= 2) {
    return { type: 'spelling' }
  }

  return { type: exercise.kind === 'type' ? 'spelling' : 'other-verb' }
}

/** Statistikaga bitta javobni qo'shadi (yangi obyekt) */
export function addVerbAnswer(
  stats: VerbAdaptiveStats | undefined,
  kind: VerbExerciseKind,
  diagnosis: VerbErrorDiagnosis | null,
  verbBase: string,
  /** Bola nima javob berdi — xato misoli uchun */
  given?: string,
): VerbAdaptiveStats {
  const next: VerbAdaptiveStats = {
    ...stats,
    errors: { ...stats?.errors },
    kinds: { ...stats?.kinds },
    confusions: { ...stats?.confusions },
    examples: { ...stats?.examples },
  }
  const kindStat = next.kinds![kind] ?? { answered: 0, correct: 0 }
  next.kinds![kind] = {
    answered: kindStat.answered + 1,
    correct: kindStat.correct + (diagnosis ? 0 : 1),
  }
  if (diagnosis) {
    next.errors![diagnosis.type] = (next.errors![diagnosis.type] ?? 0) + 1
    if (given && kind !== 'meaning' && kind !== 'triplet') {
      const example = `${verbBase} → ${given.trim().toLowerCase()}`
      const list = (next.examples![diagnosis.type] ?? []).filter((item) => item !== example)
      next.examples![diagnosis.type] = [example, ...list].slice(0, 3)
    }
    if (diagnosis.confusedWith) {
      const key = `${verbBase}>${diagnosis.confusedWith}`
      next.confusions![key] = (next.confusions![key] ?? 0) + 1
    }
  }
  return next
}

/** Odatiy xato uchun eng kam marta va ulush */
const DOMINANT_MIN = 3
const DOMINANT_SHARE = 0.4

/** Eng ko'p uchraydigan xato turi — kamida 3 marta va barcha xatolarning 40%+ */
export function dominantError(stats: VerbAdaptiveStats | undefined): { type: VerbErrorType; count: number } | null {
  const entries = Object.entries(stats?.errors ?? {}) as Array<[VerbErrorType, number]>
  const total = entries.reduce((sum, [, count]) => sum + count, 0)
  const top = entries.sort((a, b) => b[1] - a[1])[0]
  if (!top || top[1] < DOMINANT_MIN || top[1] / total < DOMINANT_SHARE) return null
  return { type: top[0], count: top[1] }
}

/** Mashq turi zaif hisoblanishi uchun */
const KIND_MIN_ANSWERS = 6
const KIND_WEAK_ACCURACY = 0.8

/** Eng zaif mashq turi — aniqligi 80% dan past, kamida 6 javob */
export function weakestVerbKind(
  stats: VerbAdaptiveStats | undefined,
): { kind: VerbExerciseKind; accuracy: number; answered: number } | null {
  let weakest: { kind: VerbExerciseKind; accuracy: number; answered: number } | null = null
  for (const [kind, value] of Object.entries(stats?.kinds ?? {}) as Array<
    [VerbExerciseKind, { answered: number; correct: number }]
  >) {
    if (value.answered < KIND_MIN_ANSWERS) continue
    const accuracy = value.correct / value.answered
    if (accuracy >= KIND_WEAK_ACCURACY) continue
    if (!weakest || accuracy < weakest.accuracy) weakest = { kind, accuracy, answered: value.answered }
  }
  return weakest
}

/** Ko'p adashtiriladigan juftlar — kamida 2 marta, eng ko'pi birinchi */
export function topConfusions(
  stats: VerbAdaptiveStats | undefined,
  limit = 3,
): Array<{ verb: string; with: string; count: number }> {
  return Object.entries(stats?.confusions ?? {})
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([key, count]) => {
      const [verb, other] = key.split('>')
      return { verb: verb!, with: other!, count }
    })
}

/** Har xato turi uchun tushuntirish va DAVO — bola ko'radigan matn */
export const ERROR_ADVICE: Record<VerbErrorType, { title: string; tip: string }> = {
  overregularize: {
    title: '«-ed» qo‘shish (goed, buyed)',
    tip: 'Bu fe‘llar «-ed» OLMAYDI — ular noto‘g‘ri. Avval oilasini eslang: buy → b-ought.',
  },
  'form-swap': {
    title: '2- va 3-shaklni almashtirish',
    tip: '2-shakl — «kecha nima qildim» (went). 3-shakl — have/has bilan (have gone).',
  },
  'base-form': {
    title: 'O‘tgan zamonga 1-shakl',
    tip: '«Yesterday», «last week» bo‘lsa — 2-shakl kerak: go emas, went.',
  },
  'other-verb': {
    title: 'O‘xshash fe‘llarni adashtirish',
    tip: 'buy-bought va bring-brought — tovushi yaqin, ma‘nosi boshqa. Ilova ularni yonma-yon so‘raydi.',
  },
  meaning: {
    title: 'Ma‘noni unutish',
    tip: 'Har fe‘lni misol gap bilan eslang — ma‘no gapda yaxshiroq qoladi.',
  },
  spelling: {
    title: 'Yozishdagi xatolar',
    tip: 'Shaklni yozishdan oldin ovoz chiqarib ayting: talaffuz harflarni eslatadi.',
  },
}

/** Mashq turlarining o'zbekcha nomi */
export const VERB_KIND_NAMES: Record<VerbExerciseKind, string> = {
  meaning: 'Ma‘no',
  form: '2-/3-shakl',
  cloze: 'Gap ichida',
  triplet: 'Uch shakl',
  type: 'Yozish',
}

/** Moslashuv rejasi — dars qanday o'zgartirildi (bola uchun izoh ham) */
export interface VerbLessonAdaptation {
  /** Qo'shimcha berilgan mashq turi (zaif tur) */
  extraKind: VerbExerciseKind | null
  /** Kontrast savollar soni (adashtiriladigan juftlar) */
  contrasts: number
}

/**
 * DARSNI MOSLASH — asosiy darsga o'rganilgan narsalar asosida qo'shimcha:
 *
 *  1. ZAIF mashq turi (masalan, yozish 62%) — darsdagi har fe'lga
 *     shu turdan bittadan (eng ko'pi 4 ta), dars oxiriga aralash;
 *  2. KONTRAST — darsdagi fe'l avval boshqa fe'l bilan adashtirilgan
 *     bo'lsa, variantlari orasida AYNAN o'sha fe'lning shakli bo'lgan
 *     savol: bola ikkalasini yonma-yon farqlashni o'rganadi.
 *
 * Bir fe'lning ikki mashqi ketma-ket kelmaydi (interleaving saqlanadi).
 */
export function adaptVerbLesson(
  base: readonly VerbExercise[],
  verbs: readonly IrregularVerb[],
  stats: VerbAdaptiveStats | undefined,
  pool: readonly IrregularVerb[],
  random: () => number = Math.random,
): { exercises: VerbExercise[]; adaptation: VerbLessonAdaptation } {
  const extras: VerbExercise[] = []

  const weak = weakestVerbKind(stats)
  if (weak) {
    for (const verb of verbs.slice(0, 4)) {
      const item = exerciseOfKind(verb, weak.kind, pool, random)
      if (item) extras.push(item)
    }
  }

  let contrasts = 0
  const inLesson = new Set(verbs.map((verb) => verb.base))
  for (const pair of topConfusions(stats, 5)) {
    if (!inLesson.has(pair.verb)) continue
    const verb = verbs.find((item) => item.base === pair.verb)!
    const other = pool.find((item) => item.base === pair.with)
    if (!other) continue
    const item = exerciseOfKind(verb, 'form', pool, random, other.past.split('/')[0])
    if (item) {
      extras.push(item)
      contrasts += 1
    }
  }

  // Qo'shimchalarni oxiriga — bir fe'l ketma-ket kelmasin
  const result = [...base]
  for (const item of extras) {
    const last = result.at(-1)
    if (last && last.verb.base === item.verb.base) result.splice(result.length - 1, 0, item)
    else result.push(item)
  }

  return { exercises: result, adaptation: { extraKind: weak?.kind ?? null, contrasts } }
}

/** Fe'llar uchun oraliq sozlash — kamroq sinov yetadi (fe'llar soni oz) */
export const VERB_MIN_RECALL_SAMPLES = 20

/**
 * XATOLAR USTIDA ISHLASH — eng ko'p qiynagan fe'llar.
 *
 * Ball = unutilgan marta × 2 + adashtirilgan marta (juftning har ikki
 * tomoni). Faqat o'rganilgan (box ≥ 1) va ball > 0 fe'llar.
 */
export function troubleVerbs(
  progress: Readonly<Record<string, { box: number; lapses: number }>>,
  stats: VerbAdaptiveStats | undefined,
  limit = 8,
): string[] {
  const score = new Map<string, number>()
  for (const [base, state] of Object.entries(progress)) {
    if (state.box >= 1 && state.lapses > 0) score.set(base, state.lapses * 2)
  }
  for (const [key, count] of Object.entries(stats?.confusions ?? {})) {
    for (const base of key.split('>')) {
      if ((progress[base]?.box ?? 0) >= 1) score.set(base, (score.get(base) ?? 0) + count)
    }
  }
  return [...score.entries()]
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .slice(0, limit)
    .map(([base]) => base)
}
