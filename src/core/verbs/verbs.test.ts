import { describe, expect, it } from 'vitest'
import { ALL_IRREGULAR_VERBS, VERB_FAMILIES } from '@/content/irregularVerbs'
import {
  BLANK,
  buildVerbLesson,
  clozeOf,
  dueVerbs,
  exercisesFor,
  familyStars,
  gradeVerb,
  isCorrectForm,
  regularized,
  splitChange,
} from './index'

/** Barqaror tasodif */
function seeded(seed = 7) {
  let value = seed
  return () => ((value = (value * 9301 + 49297) % 233280) / 233280)
}

const DAY = 24 * 60 * 60 * 1000

describe('kontent — noto‘g‘ri fe‘llar', () => {
  it('fe‘llar takrorlanmaydi', () => {
    const bases = ALL_IRREGULAR_VERBS.map((verb) => verb.base)
    expect(new Set(bases).size).toBe(bases.length)
  })

  it('har misol gapida o‘tgan zamon shakli BOR (gap ichida mashqi uchun)', () => {
    for (const verb of ALL_IRREGULAR_VERBS) {
      expect(clozeOf(verb), `${verb.base}: "${verb.example.en}"`).not.toBeNull()
    }
  })

  it('har oilada fe‘l bor, id lar noyob', () => {
    expect(new Set(VERB_FAMILIES.map((family) => family.id)).size).toBe(VERB_FAMILIES.length)
    for (const family of VERB_FAMILIES) expect(family.verbs.length).toBeGreaterThan(0)
  })

  it('A–B–B oilalarida 2- va 3-shakl bir xil, A–A–A da uchalasi', () => {
    for (const family of VERB_FAMILIES) {
      for (const verb of family.verbs) {
        if (family.pattern === 'A – A – A') {
          expect([verb.past, verb.participle]).toEqual([verb.base, verb.base])
        }
        if (family.pattern === 'A – B – B') expect(verb.past).toBe(verb.participle)
        if (family.pattern === 'A – B – A') expect(verb.participle).toBe(verb.base)
      }
    }
  })
})

describe('Leitner', () => {
  it('to‘g‘ri — keyingi quti va uzoqroq takror; xato — 1-qutiga', () => {
    const first = gradeVerb(undefined, true, 0)
    expect(first).toMatchObject({ box: 1, due: DAY, lapses: 0 })

    const second = gradeVerb(first, true, 0)
    expect(second.box).toBe(2)
    expect(second.due).toBe(3 * DAY)

    const wrong = gradeVerb({ box: 4, due: 0, lapses: 0 }, false, 0)
    expect(wrong).toMatchObject({ box: 1, lapses: 1 })
  })

  it('5-qutidan oshmaydi', () => {
    expect(gradeVerb({ box: 5, due: 0, lapses: 0 }, true, 0).box).toBe(5)
  })

  it('takrorlash vaqti kelganlar, zaifi birinchi', () => {
    const progress = {
      go: { box: 3, due: 0, lapses: 0 },
      buy: { box: 1, due: 0, lapses: 2 },
      see: { box: 2, due: 10 * DAY, lapses: 0 },
    }
    expect(dueVerbs(progress, DAY)).toEqual(['buy', 'go'])
  })

  it('oila yulduzlari eng zaif fe‘lga qarab', () => {
    const progress = { a: { box: 5, due: 0, lapses: 0 }, b: { box: 3, due: 0, lapses: 0 } }
    expect(familyStars(['a', 'b'], progress)).toBe(2)
    expect(familyStars(['a', 'c'], progress)).toBe(0)
  })
})

describe('mashqlar', () => {
  const go = ALL_IRREGULAR_VERBS.find((verb) => verb.base === 'go')!
  const be = ALL_IRREGULAR_VERBS.find((verb) => verb.base === 'be')!

  it('eng ko‘p xato — "-ed" — variantlar orasida', () => {
    expect(regularized('go')).toBe('goed')
    expect(regularized('take')).toBe('taked')
    expect(regularized('fly')).toBe('flied')
    const form = exercisesFor(go, 0, ALL_IRREGULAR_VERBS, seeded()).find(
      (exercise) => exercise.kind === 'form' && exercise.ask === 'past',
    )!
    expect(form.kind === 'form' && form.options).toContain('goed')
    expect(form.kind === 'form' && form.options).toContain('went')
  })

  it('variantlar takrorlanmaydi va to‘g‘risi bittagina', () => {
    for (const verb of ALL_IRREGULAR_VERBS) {
      for (const exercise of exercisesFor(verb, 2, ALL_IRREGULAR_VERBS, seeded())) {
        if (exercise.kind === 'form' || exercise.kind === 'cloze' || exercise.kind === 'meaning') {
          expect(new Set(exercise.options).size, verb.base).toBe(exercise.options.length)
          expect(exercise.options.filter((option) => option === exercise.correct)).toHaveLength(1)
        }
      }
    }
  })

  it('qiyinlik qutiga qarab: yangida ma‘no, mustahkamda yozish', () => {
    const fresh = exercisesFor(go, 0, ALL_IRREGULAR_VERBS, seeded()).map((exercise) => exercise.kind)
    expect(fresh).toContain('meaning')
    expect(fresh).not.toContain('type')

    const strong = exercisesFor(go, 3, ALL_IRREGULAR_VERBS, seeded()).map((exercise) => exercise.kind)
    expect(strong).toContain('triplet')
    expect(strong).toContain('type')
    expect(strong).not.toContain('meaning')
  })

  it('gap ichida: o‘tgan zamon bo‘shliq bilan', () => {
    expect(clozeOf(go)).toEqual({ sentence: `We ${BLANK} to the park.`, correct: 'went' })
    expect(clozeOf(be)?.correct).toBe('was')
  })

  it('javob tekshiruvi: katta harf, bo‘shliq, was/were', () => {
    expect(isCorrectForm('went', '  Went ')).toBe(true)
    expect(isCorrectForm('was/were', 'were')).toBe(true)
    expect(isCorrectForm('was/were', 'was')).toBe(true)
    expect(isCorrectForm('went', 'goed')).toBe(false)
    expect(isCorrectForm('went', '')).toBe(false)
  })

  it('dars: bir fe‘lning mashqlari ketma-ket kelmaydi', () => {
    const family = VERB_FAMILIES.find((item) => item.id === 'ought')!
    const lesson = buildVerbLesson(family.verbs, () => 1, ALL_IRREGULAR_VERBS, seeded())
    expect(lesson.length).toBeGreaterThan(6)
    expect(lesson.length).toBeLessThanOrEqual(16)
    for (let i = 1; i < lesson.length; i += 1) {
      expect(lesson[i]!.verb.base).not.toBe(lesson[i - 1]!.verb.base)
    }
  })

  it('o‘zgargan qismni ajratadi', () => {
    expect(splitChange('sleep', 'slept')).toEqual(['sle', 'pt'])
    expect(splitChange('buy', 'bought')).toEqual(['b', 'ought'])
    expect(splitChange('cut', 'cut')).toEqual(['cut', ''])
  })
})
