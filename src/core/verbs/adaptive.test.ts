import { describe, expect, it } from 'vitest'
import { ALL_IRREGULAR_VERBS } from '@/content/irregularVerbs'
import {
  adaptVerbLesson,
  addVerbAnswer,
  diagnoseVerbError,
  dominantError,
  exercisesFor,
  gradeVerb,
  topConfusions,
  troubleVerbs,
  weakestVerbKind,
  type VerbAdaptiveStats,
  type VerbExercise,
} from './index'

const verb = (base: string) => ALL_IRREGULAR_VERBS.find((item) => item.base === base)!
const form = (base: string, ask: 'past' | 'participle'): VerbExercise => ({
  kind: 'form',
  verb: verb(base),
  ask,
  correct: ask === 'past' ? verb(base).past : verb(base).participle,
  options: [],
})

function seeded(seed = 3) {
  let value = seed
  return () => ((value = (value * 9301 + 49297) % 233280) / 233280)
}

describe('diagnoseVerbError — xato tashxisi', () => {
  const pool = ALL_IRREGULAR_VERBS

  it('to‘g‘ri javob — tashxis yo‘q', () => {
    expect(diagnoseVerbError(form('go', 'past'), 'went', pool)).toBeNull()
  })

  it('-ed qo‘shish', () => {
    expect(diagnoseVerbError(form('go', 'past'), 'goed', pool)?.type).toBe('overregularize')
    // Yozishda "buyed" — fe'l + ed
    const typing: VerbExercise = { kind: 'type', verb: verb('buy'), ask: 'past', correct: 'bought' }
    expect(diagnoseVerbError(typing, 'buyed', pool)?.type).toBe('overregularize')
  })

  it('2- va 3-shaklni almashtirish', () => {
    expect(diagnoseVerbError(form('go', 'past'), 'gone', pool)?.type).toBe('form-swap')
    expect(diagnoseVerbError(form('go', 'participle'), 'went', pool)?.type).toBe('form-swap')
  })

  it('1-shakl', () => {
    expect(diagnoseVerbError(form('go', 'past'), 'go', pool)?.type).toBe('base-form')
  })

  it('boshqa fe‘l — qaysi biri ekani eslab qolinadi', () => {
    expect(diagnoseVerbError(form('buy', 'past'), 'brought', pool)).toEqual({
      type: 'other-verb',
      confusedWith: 'bring',
    })
  })

  it('yozishdagi kichik xato', () => {
    const typing: VerbExercise = { kind: 'type', verb: verb('think'), ask: 'past', correct: 'thought' }
    expect(diagnoseVerbError(typing, 'thougth', pool)?.type).toBe('spelling')
  })

  it('uch shaklda -ed plitka — overregularize, tartib — form-swap', () => {
    const triplet: VerbExercise = {
      kind: 'triplet',
      verb: verb('drink'),
      tiles: [],
      answer: ['drink', 'drank', 'drunk'],
    }
    expect(diagnoseVerbError(triplet, 'drink drinked drunk', pool)?.type).toBe('overregularize')
    expect(diagnoseVerbError(triplet, 'drink drunk drank', pool)?.type).toBe('form-swap')
    expect(diagnoseVerbError(triplet, 'drink drank drunk', pool)).toBeNull()
  })
})

describe('statistika va xulosalar', () => {
  function record(count: number, type: Parameters<typeof addVerbAnswer>[2], kind: VerbExercise['kind'] = 'form', stats?: VerbAdaptiveStats) {
    let next = stats
    for (let i = 0; i < count; i += 1) next = addVerbAnswer(next, kind, type, 'buy')
    return next!
  }

  it('odatiy xato — kamida 3 marta va 40%+', () => {
    let stats = record(4, { type: 'overregularize' })
    stats = record(1, { type: 'form-swap' }, 'form', stats)
    expect(dominantError(stats)).toEqual({ type: 'overregularize', count: 4 })
    expect(dominantError(record(2, { type: 'meaning' }))).toBeNull()
  })

  it('eng zaif mashq turi — kamida 6 javob va 80% dan past', () => {
    let stats = record(4, { type: 'spelling' }, 'type')
    stats = record(3, null, 'type', stats)
    stats = record(8, null, 'form', stats)
    expect(weakestVerbKind(stats)).toMatchObject({ kind: 'type', answered: 7 })
  })

  it('adashtiriladigan juftlar — kamida 2 marta', () => {
    let stats = record(2, { type: 'other-verb', confusedWith: 'bring' })
    stats = addVerbAnswer(stats, 'form', { type: 'other-verb', confusedWith: 'teach' }, 'think')
    expect(topConfusions(stats)).toEqual([{ verb: 'buy', with: 'bring', count: 2 }])
  })
})

describe('adaptVerbLesson — darsni moslash', () => {
  const verbs = [verb('buy'), verb('bring'), verb('think')]
  const base = verbs.flatMap((item) => exercisesFor(item, 1, ALL_IRREGULAR_VERBS, seeded()))

  it('o‘rganilgan narsa bo‘lmasa — dars o‘zgarmaydi', () => {
    const { exercises, adaptation } = adaptVerbLesson(base, verbs, undefined, ALL_IRREGULAR_VERBS, seeded())
    expect(exercises).toHaveLength(base.length)
    expect(adaptation).toEqual({ extraKind: null, contrasts: 0 })
  })

  it('zaif turga qo‘shimcha va adashtirilgan juftga kontrast savol', () => {
    const stats: VerbAdaptiveStats = {
      kinds: { triplet: { answered: 10, correct: 5 } },
      confusions: { 'buy>bring': 3 },
    }
    const { exercises, adaptation } = adaptVerbLesson(base, verbs, stats, ALL_IRREGULAR_VERBS, seeded())

    expect(adaptation).toEqual({ extraKind: 'triplet', contrasts: 1 })
    expect(exercises.length).toBe(base.length + verbs.length + 1)
    // Kontrast: buy savolida variantlar orasida "brought" bor
    const contrast = exercises
      .slice(base.length)
      .find((item) => item.kind === 'form' && item.verb.base === 'buy')
    expect(contrast?.kind === 'form' && contrast.options).toContain('brought')
    // Bir fe'l ketma-ket kelmaydi (qo'shilgan qismda)
    for (let i = base.length; i < exercises.length; i += 1) {
      expect(exercises[i]!.verb.base).not.toBe(exercises[i - 1]!.verb.base)
    }
  })
})

describe('gradeVerb — oraliq ko‘paytuvchisi', () => {
  const DAY = 24 * 60 * 60 * 1000
  it('2-qutidan yuqorida qo‘llanadi, 1-qutida yo‘q', () => {
    expect(gradeVerb(undefined, true, 0, 1.5).due).toBe(DAY)
    expect(gradeVerb({ box: 1, due: 0, lapses: 0 }, true, 0, 1.5).due).toBe(4.5 * DAY)
  })
})

describe('tashxis — "-ed" haqiqiy shakl bo‘lgan fe‘llar', () => {
  it('show: 3-shakl so‘ralganda "showed" — almashtirish, -ed odati EMAS', () => {
    const exercise: VerbExercise = { kind: 'form', verb: verb('show'), ask: 'participle', correct: 'shown', options: [] }
    expect(diagnoseVerbError(exercise, 'showed', ALL_IRREGULAR_VERBS)?.type).toBe('form-swap')
  })

  it('o‘z xatolari misol sifatida saqlanadi (har turdan 3 ta, takrorlanmasdan)', () => {
    let stats = addVerbAnswer(undefined, 'form', { type: 'overregularize' }, 'go', 'goed')
    stats = addVerbAnswer(stats, 'form', { type: 'overregularize' }, 'go', 'goed')
    stats = addVerbAnswer(stats, 'type', { type: 'overregularize' }, 'buy', 'Buyed ')
    expect(stats.examples?.overregularize).toEqual(['buy → buyed', 'go → goed'])
  })
})

describe('troubleVerbs — xatolar ustida ishlash', () => {
  it('unutilgan va adashtirilganlar ball bo‘yicha; o‘rganilmagan chiqmaydi', () => {
    const progress = {
      go: { box: 1, due: 0, lapses: 3 },
      buy: { box: 2, due: 0, lapses: 1 },
      bring: { box: 3, due: 0, lapses: 0 },
      eat: { box: 4, due: 0, lapses: 0 },
    }
    const stats: VerbAdaptiveStats = { confusions: { 'buy>bring': 3, 'see>saw': 5 } }
    expect(troubleVerbs(progress, stats)).toEqual(['go', 'buy', 'bring'])
    expect(troubleVerbs({}, undefined)).toEqual([])
  })
})
