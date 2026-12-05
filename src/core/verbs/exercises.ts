import type { IrregularVerb } from '@/content/irregularVerbs'
import { shuffle, type RandomSource } from '@/lib/random'

/** Qaysi shakl so'raladi */
export type VerbForm = 'past' | 'participle'

export type VerbExercise =
  /** 1-shakl → o'zbekcha ma'nosi (variantlar) */
  | { kind: 'meaning'; verb: IrregularVerb; options: string[]; correct: string }
  /** 1-shakl → 2- yoki 3-shakl (variantlar) */
  | { kind: 'form'; verb: IrregularVerb; ask: VerbForm; options: string[]; correct: string }
  /** Gapdagi bo'shliq — o'tgan zamon (variantlar) */
  | { kind: 'cloze'; verb: IrregularVerb; sentence: string; options: string[]; correct: string }
  /** Uchala shaklni TARTIB bilan bosish (plitkalar) */
  | { kind: 'triplet'; verb: IrregularVerb; tiles: string[]; answer: [string, string, string] }
  /** Shaklni yozish (klaviatura) */
  | { kind: 'type'; verb: IrregularVerb; ask: VerbForm; correct: string }

/** Bo'shliq belgisi */
export const BLANK = '____'

/**
 * Eng ko'p uchraydigan XATO — fe'lni "to'g'ri" deb -ed qo'shish
 * (buyed, goed, taked). Variantlar orasida aynan shu bo'lishi kerak:
 * bola xatoni ongli ravishda rad etishni o'rganadi.
 */
export function regularized(base: string): string {
  // "be" + d = "bed" (karavot) — haqiqiy so'z, chalg'ituvchi bo'lolmaydi
  if (base === 'be') return 'beed'
  if (base.endsWith('e')) return `${base}d`
  if (/[^aeiou]y$/.test(base)) return `${base.slice(0, -1)}ied`
  return `${base}ed`
}

/** Shakllar (be uchun was/were — ikkalasi ham to'g'ri) */
export function formOf(verb: IrregularVerb, ask: VerbForm): string {
  return ask === 'past' ? verb.past : verb.participle
}

/** Javob to'g'rimi — katta-kichik harf, bo'shliqlarga e'tiborsiz; "was/were" uchun ikkalasi */
export function isCorrectForm(expected: string, given: string): boolean {
  const normalize = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ')
  const answer = normalize(given)
  if (answer.length === 0) return false
  const accepted = normalize(expected).split('/')
  return accepted.includes(answer) || answer === normalize(expected)
}

/** Takrorlanmas, to'g'risidan farqli variantlar — eng ko'pi `count` ta */
function distinctOptions(correct: string, candidates: readonly string[], count: number): string[] {
  const result: string[] = []
  for (const candidate of candidates) {
    if (!candidate || candidate === correct || result.includes(candidate)) continue
    result.push(candidate)
    if (result.length >= count) break
  }
  return result
}

/**
 * Shakl savoli uchun chalg'ituvchilar:
 *  1. -ed bilan "to'g'rilangan" xato (buyed);
 *  2. boshqa shakl (2- o'rniga 3-, bu ham ko'p uchraydigan chalkashlik);
 *  3. boshqa fe'llarning SHU shakli.
 */
function formDistractors(
  verb: IrregularVerb,
  ask: VerbForm,
  pool: readonly IrregularVerb[],
  random: RandomSource,
): string[] {
  const correct = formOf(verb, ask)
  const other = formOf(verb, ask === 'past' ? 'participle' : 'past')
  const others = shuffle(
    pool.filter((candidate) => candidate.base !== verb.base).map((candidate) => formOf(candidate, ask)),
    random,
  )
  return distinctOptions(correct, [regularized(verb.base), other, verb.base, ...others], 3)
}

/** Gapdagi o'tgan zamon shaklini bo'shliq bilan almashtiradi (topilmasa `null`) */
export function clozeOf(verb: IrregularVerb): { sentence: string; correct: string } | null {
  const forms = verb.past.split('/')
  for (const form of forms) {
    const pattern = new RegExp(`\\b${form}\\b`, 'i')
    const match = pattern.exec(verb.example.en)
    if (match) {
      return { sentence: verb.example.en.replace(pattern, BLANK), correct: match[0].toLowerCase() }
    }
  }
  return null
}

/**
 * Bir fe'l uchun mashqlar — QIYINLIK bo'yicha.
 *
 * `box` — fe'lning hozirgi qutisi. Yangi fe'lga (0) ma'no va tanib olish;
 * tanishiga — gap ichida va tartib bilan yig'ish; mustahkamiga —
 * yozish (eng kuchli eslab chaqirish, generation effect).
 */
export function exercisesFor(
  verb: IrregularVerb,
  box: number,
  pool: readonly IrregularVerb[],
  random: RandomSource = Math.random,
): VerbExercise[] {
  const list: VerbExercise[] = []
  const others = pool.filter((candidate) => candidate.base !== verb.base)

  if (box === 0) {
    const meanings = distinctOptions(verb.uz, shuffle(others.map((candidate) => candidate.uz), random), 3)
    list.push({ kind: 'meaning', verb, correct: verb.uz, options: shuffle([verb.uz, ...meanings], random) })
  }

  const past = formOf(verb, 'past')
  list.push({
    kind: 'form',
    verb,
    ask: 'past',
    correct: past,
    options: shuffle([past, ...formDistractors(verb, 'past', pool, random)], random),
  })

  const cloze = clozeOf(verb)
  if (cloze) {
    const wrong = distinctOptions(
      verb.past,
      [regularized(verb.base), verb.participle, verb.base, ...shuffle(others.map((candidate) => candidate.past), random)],
      3,
    ).filter((option) => !isCorrectForm(verb.past, option))
    list.push({
      kind: 'cloze',
      verb,
      sentence: cloze.sentence,
      correct: cloze.correct,
      options: shuffle([cloze.correct, ...wrong.slice(0, 3)], random),
    })
  }

  const participle = formOf(verb, 'participle')
  list.push({
    kind: 'form',
    verb,
    ask: 'participle',
    correct: participle,
    options: shuffle([participle, ...formDistractors(verb, 'participle', pool, random)], random),
  })

  if (box >= 1) {
    const answer: [string, string, string] = [verb.base, verb.past, verb.participle]
    // Bitta "tuzoq" plitka — -ed li xato shakl
    const decoy = regularized(verb.base)
    const tiles = answer.includes(decoy) ? [...answer] : [...answer, decoy]
    list.push({ kind: 'triplet', verb, answer, tiles: shuffle(tiles, random) })
  }

  if (box >= 2) {
    const ask: VerbForm = random() < 0.5 ? 'past' : 'participle'
    list.push({ kind: 'type', verb, ask, correct: formOf(verb, ask) })
  }

  return list
}

/**
 * Dars: oila fe'llari bo'yicha mashqlar ARALASH tartibda (interleaving),
 * lekin bir fe'lning ikki mashqi ketma-ket kelmaydi — miya javobni
 * "hozirgina ko'rdim" deb emas, xotiradan chiqarsin.
 */
export function buildVerbLesson(
  verbs: readonly IrregularVerb[],
  boxOf: (base: string) => number,
  pool: readonly IrregularVerb[],
  random: RandomSource = Math.random,
  limit = 16,
): VerbExercise[] {
  const queues = verbs.map((verb) => exercisesFor(verb, boxOf(verb.base), pool, random))
  const result: VerbExercise[] = []
  let round = 0
  while (result.length < limit && queues.some((queue) => queue.length > round)) {
    for (const queue of shuffle(queues, random)) {
      const item = queue[round]
      if (!item) continue
      if (result.at(-1)?.verb.base === item.verb.base) continue
      result.push(item)
      if (result.length >= limit) break
    }
    round += 1
  }
  return result
}

/**
 * O'zgargan qismni ajratish: umumiy boshlanish + o'zgargan qoldiq.
 * sleep → slept: ["sle", "pt"]; buy → bought: ["b", "ought"].
 * Ekranda o'zgargan qism rangda — ko'z naqshni darhol ko'radi.
 */
export function splitChange(base: string, form: string): [string, string] {
  let index = 0
  while (index < base.length && index < form.length && base[index] === form[index]) index += 1
  return [form.slice(0, index), form.slice(index)]
}

/**
 * Aniq bir TURDAGI mashq — qutidan qat'i nazar (moslashuv uchun: zaif
 * mashq turiga qo'shimcha). `trap` — variantlar orasida albatta
 * bo'lishi kerak shakl (kontrast: adashtiriladigan fe'lning shakli).
 */
export function exerciseOfKind(
  verb: IrregularVerb,
  kind: VerbExercise['kind'],
  pool: readonly IrregularVerb[],
  random: RandomSource = Math.random,
  trap?: string,
): VerbExercise | null {
  if (kind === 'form') {
    const ask: VerbForm = random() < 0.5 ? 'past' : 'participle'
    const correct = formOf(verb, ask)
    const distractors = distinctOptions(
      correct,
      [...(trap ? [trap] : []), ...formDistractors(verb, ask, pool, random)],
      3,
    )
    return { kind, verb, ask, correct, options: shuffle([correct, ...distractors], random) }
  }
  // Qolgan turlar — qutiga qarab tuzilgan ro'yxatdan (eng to'liq quti: 2)
  return exercisesFor(verb, kind === 'meaning' ? 0 : 2, pool, random).find((item) => item.kind === kind) ?? null
}
