import { describe, expect, it } from 'vitest'
import type { CardRecord } from '@/core/db'
import type { ExerciseType } from '@/core/types'
import { seededRandom } from '@/lib/random'
import { MATCHING_SIZE, generateExercise, pickExerciseType } from './generate'
import { MAX_CHOICES } from './types'

function makeCard(overrides: Partial<CardRecord> = {}): CardRecord {
  return {
    id: 'en:hello',
    word: 'hello',
    translation: 'salom',
    language: 'en',
    topic: 'Salomlashish',
    interval: 0,
    repetitions: 0,
    easeFactor: 2.5,
    dueDate: 0,
    createdAt: 0,
    lastReviewedAt: null,
    totalReviews: 0,
    lapses: 0,
    ...overrides,
  }
}

/** Chalg'ituvchi variantlar uchun yetarlicha katta to'plam */
const POOL: CardRecord[] = [
  makeCard(),
  makeCard({ id: 'en:water', word: 'water', translation: 'suv', topic: 'Ovqat' }),
  makeCard({ id: 'en:bread', word: 'bread', translation: 'non', topic: 'Ovqat' }),
  makeCard({ id: 'en:book', word: 'book', translation: 'kitob', topic: 'Maktab' }),
  makeCard({ id: 'en:house', word: 'house', translation: 'uy', topic: 'Oila' }),
  makeCard({ id: 'en:bye', word: 'bye', translation: 'xayr', topic: 'Salomlashish' }),
]

const SENTENCE = {
  sentence: 'This is my house',
  sentenceTranslation: 'Bu mening uyim',
}

/** Bir necha urug' bilan sinash — natija bitta tasodifga bog'liq qolmasin */
const SEEDS = [1, 7, 42, 123, 999]

describe('pickExerciseType — adaptiv qiyinlik', () => {
  it('yangi so‘z (repetitions 0) eng oson turdan boshlanadi', () => {
    for (const seed of SEEDS) {
      const type = pickExerciseType({
        card: makeCard({ repetitions: 0 }),
        pool: POOL,
        allowAudio: true,
        random: seededRandom(seed),
      })

      expect(type).toBe('recognition')
    }
  })

  it('repetitions 1 da eshitib tushunish qo‘shiladi', () => {
    const types = SEEDS.map((seed) =>
      pickExerciseType({
        card: makeCard({ repetitions: 1 }),
        pool: POOL,
        allowAudio: true,
        random: seededRandom(seed),
      }),
    )

    expect(
      types.every(
        (type) => type === 'recognition' || type === 'listening' || type === 'matching',
      ),
    ).toBe(true)
  })

  it('repetitions 2–3 da aktiv yozish talab qilinadi', () => {
    const types = SEEDS.map((seed) =>
      pickExerciseType({
        card: makeCard({ repetitions: 3 }),
        pool: POOL,
        allowAudio: true,
        random: seededRandom(seed),
      }),
    )

    expect(types.every((type) => type === 'listening' || type === 'recall')).toBe(true)
    expect(types).not.toContain('recognition')
  })

  it('repetitions 4+ da eng qiyin turlar', () => {
    const types = SEEDS.map((seed) =>
      pickExerciseType({
        card: makeCard({ repetitions: 6, ...SENTENCE }),
        pool: POOL,
        allowAudio: true,
        random: seededRandom(seed),
      }),
    )

    expect(
      types.every(
        (type) => type === 'recall' || type === 'construction' || type === 'spelling',
      ),
    ).toBe(true)
  })

  it('bosqich qiyinlikni KO‘TARADI — yangi so‘z ham xilma-xil chiqadi', () => {
    // Yangi so'zning `repetitions` i 0, ya'ni zinapoyada faqat
    // "tanib olish" ochiq. Shu sababli birinchi darsdagi HAMMA savol
    // bir xil bo'lardi. Bosqich shu cheklovni seans ichida ochadi.
    const card = makeCard({ repetitions: 0 })

    const types = SEEDS.map((seed) =>
      pickExerciseType({
        card,
        pool: POOL,
        allowAudio: true,
        stage: 2,
        random: seededRandom(seed),
      }),
    )

    expect(types.every((type) => type === 'recognition')).toBe(false)
  })

  it('bosqich berilmasa xatti-harakat O‘ZGARMAYDI', () => {
    const type = pickExerciseType({
      card: makeCard({ repetitions: 0 }),
      pool: POOL,
      allowAudio: true,
      random: seededRandom(1),
    })

    expect(type).toBe('recognition')
  })
})

describe('pickExerciseType — mavjud bo‘lmagan turlarni chetlab o‘tish', () => {
  it('audio yo‘q bo‘lsa, eshitib tushunish tanlanmaydi', () => {
    const types = SEEDS.map((seed) =>
      pickExerciseType({
        card: makeCard({ repetitions: 1 }),
        pool: POOL,
        allowAudio: false,
        random: seededRandom(seed),
      }),
    )

    expect(types).not.toContain('listening')
  })

  it('audio yo‘q va repetitions 3 bo‘lsa — yozishga tushadi', () => {
    const types = SEEDS.map((seed) =>
      pickExerciseType({
        card: makeCard({ repetitions: 3 }),
        pool: POOL,
        allowAudio: false,
        random: seededRandom(seed),
      }),
    )

    expect(types.every((type) => type === 'recall')).toBe(true)
  })

  it('jumla yo‘q bo‘lsa, jumla qurish tanlanmaydi', () => {
    const types = SEEDS.map((seed) =>
      pickExerciseType({
        card: makeCard({ repetitions: 8 }), // jumla maydonlari yo'q
        pool: POOL,
        allowAudio: true,
        random: seededRandom(seed),
      }),
    )

    // Jumlasiz kartada shu pog'onadan faqat yozish va harfma-harf qoladi
    expect(types.every((type) => type === 'recall' || type === 'spelling')).toBe(true)
  })

  it('to‘plamda boshqa karta bo‘lmasa, variantli turlar tanlanmaydi', () => {
    const single = makeCard({ repetitions: 0 })

    const type = pickExerciseType({
      card: single,
      pool: [single],
      allowAudio: true,
      random: seededRandom(1),
    })

    expect(type).toBe('recall')
  })
})

describe('generateExercise — tanib olish', () => {
  it('to‘g‘ri javob variantlar orasida va indeks unga mos', () => {
    for (const seed of SEEDS) {
      const exercise = generateExercise({
        card: makeCard({ repetitions: 0 }),
        pool: POOL,
        allowAudio: true,
        random: seededRandom(seed),
      })

      if (exercise.type !== 'recognition') throw new Error('kutilmagan tur')

      expect(exercise.prompt).toBe('hello')
      expect(exercise.options[exercise.correctIndex]).toBe('salom')
      expect(exercise.options.length).toBeLessThanOrEqual(MAX_CHOICES)
      expect(exercise.options.length).toBeGreaterThanOrEqual(2)
    }
  })

  it('variantlar takrorlanmaydi', () => {
    for (const seed of SEEDS) {
      const exercise = generateExercise({
        card: makeCard({ repetitions: 0 }),
        pool: POOL,
        allowAudio: true,
        random: seededRandom(seed),
      })

      if (exercise.type !== 'recognition') throw new Error('kutilmagan tur')

      expect(new Set(exercise.options).size).toBe(exercise.options.length)
    }
  })

  it('to‘g‘ri javob har doim bir xil o‘rinda turmaydi', () => {
    const indexes = new Set(
      Array.from({ length: 30 }, (_, seed) => {
        const exercise = generateExercise({
          card: makeCard({ repetitions: 0 }),
          pool: POOL,
          allowAudio: true,
          random: seededRandom(seed + 1),
        })
        return exercise.type === 'recognition' ? exercise.correctIndex : -1
      }),
    )

    // Aks holda foydalanuvchi mazmunni emas, o'rinni yodlab olardi
    expect(indexes.size).toBeGreaterThan(1)
  })

  it('bir xil mavzudagi chalg‘ituvchilar afzal ko‘riladi', () => {
    // "Salomlashish" mavzusida faqat bitta muqobil bor — "xayr".
    // U doim variantlar orasida bo'lishi kerak.
    for (const seed of SEEDS) {
      const exercise = generateExercise({
        card: makeCard({ repetitions: 0 }),
        pool: POOL,
        allowAudio: true,
        random: seededRandom(seed),
      })

      if (exercise.type !== 'recognition') throw new Error('kutilmagan tur')

      expect(exercise.options).toContain('xayr')
    }
  })
})

describe('generateExercise — jumla qurish', () => {
  it('so‘zlar aralashtiriladi, javob asl tartibda qoladi', () => {
    // Shu pog'onada bir necha tur bor — jumla qurish chiqqan urug'ni topamiz
    let exercise = null
    for (let seed = 1; seed < 60 && !exercise; seed += 1) {
      const candidate = generateExercise({
        card: makeCard({ repetitions: 6, ...SENTENCE }),
        pool: [],
        allowAudio: false,
        random: seededRandom(seed),
      })
      if (candidate.type === 'construction') exercise = candidate
    }

    if (!exercise || exercise.type !== 'construction') throw new Error('kutilmagan tur')

    expect(exercise.answer).toBe('This is my house')
    expect(exercise.prompt).toBe('Bu mening uyim')
    expect([...exercise.tokens].sort()).toEqual(['This', 'house', 'is', 'my'].sort())
  })

  it('bir so‘zli jumla uchun bu tur yaratilmaydi', () => {
    const types = SEEDS.map((seed) =>
      pickExerciseType({
        card: makeCard({ repetitions: 6, sentence: 'Hello', sentenceTranslation: 'Salom' }),
        pool: POOL,
        allowAudio: false,
        random: seededRandom(seed),
      }),
    )

    expect(types).not.toContain('construction')
  })
})

describe('generateExercise — eslab yozish', () => {
  it('tarjimadan so‘zga yo‘naltiriladi', () => {
    const exercise = generateExercise({
      card: makeCard({ repetitions: 3 }),
      pool: POOL,
      allowAudio: false,
      random: seededRandom(1),
    })

    if (exercise.type !== 'recall') throw new Error('kutilmagan tur')

    expect(exercise.prompt).toBe('salom')
    expect(exercise.answer).toBe('hello')
  })
})

describe('generateExercise — barqarorlik', () => {
  it('bir xil urug‘ bilan bir xil natija (deterministik)', () => {
    const options = {
      card: makeCard({ repetitions: 1 }),
      pool: POOL,
      allowAudio: true,
    }

    const first = generateExercise({ ...options, random: seededRandom(77) })
    const second = generateExercise({ ...options, random: seededRandom(77) })

    expect(first).toEqual(second)
  })

  it('har qanday to‘plam va sozlamada mashq yarata oladi', () => {
    // Generator hech qachon "hech narsa" qaytarmasligi kerak —
    // aks holda seans o'rtasida to'xtab qolardi.
    for (const repetitions of [0, 1, 2, 3, 4, 10]) {
      for (const allowAudio of [true, false]) {
        for (const pool of [[], POOL]) {
          const exercise = generateExercise({
            card: makeCard({ repetitions }),
            pool,
            allowAudio,
            random: seededRandom(repetitions + 1),
          })

          expect(exercise.type).toBeDefined()
          expect(exercise.card.id).toBe('en:hello')
        }
      }
    }
  })
})

describe('generateExercise — gap ichida (cloze)', () => {
  const water = makeCard({
    id: 'en:water',
    word: 'water',
    translation: 'suv',
    topic: 'Ovqat',
    repetitions: 2,
    sentence: 'I drink water every morning',
    sentenceTranslation: 'Men har tong suv ichaman',
  })

  /** Ladder tasodifiy tanlaydi — bir necha urug' bilan cloze qidiramiz */
  function findCloze(card: CardRecord, pool: CardRecord[]) {
    for (let seed = 1; seed < 60; seed += 1) {
      const exercise = generateExercise({ card, pool, allowAudio: false, random: seededRandom(seed) })
      if (exercise.type === 'cloze') return exercise
    }
    return null
  }

  it('jumlada ___ bo‘ladi, so‘zning o‘zi ko‘rinmaydi', () => {
    const cloze = findCloze(water, [water, ...POOL])

    expect(cloze).not.toBeNull()
    expect(cloze!.prompt).toContain('___')
    expect(cloze!.prompt.toLowerCase()).not.toContain('water')
  })

  it('variantlar O‘RGANILAYOTGAN tilda bo‘ladi va to‘g‘risi ichida', () => {
    const cloze = findCloze(water, [water, ...POOL])

    expect(cloze!.options).toContain('water')
    expect(cloze!.options[cloze!.correctIndex]).toBe('water')
    // Tarjima emas — o'zbekcha so'z variantlarda bo'lmasligi kerak
    expect(cloze!.options).not.toContain('suv')
  })

  it('DEFIS bilan farq qiladigan so‘z variantga TUSHMAYDI', () => {
    // Lug'atda haqiqatan shunday juftlar bor: `dining table` va
    // `dining-table`, `open air` va `open-air`. Ular variantlar ro'yxatida
    // birga chiqsa, savolga to'g'ri javob berib bo'lmaydi — ikkalasi ham
    // to'g'ri ko'rinadi, lekin bittasi xato deb belgilanadi.
    const table = makeCard({
      id: 'en:dining-table',
      word: 'dining table',
      translation: 'ovqat stoli',
      topic: 'Uy',
      repetitions: 2,
      sentence: 'We bought a dining table',
      sentenceTranslation: 'Biz ovqat stoli sotib oldik',
    })
    const twin = makeCard({
      id: 'en:dining-table-2',
      word: 'dining-table',
      translation: 'stol',
      topic: 'Uy',
    })

    const cloze = findCloze(table, [table, twin, ...POOL])

    expect(cloze).not.toBeNull()
    expect(cloze!.options).not.toContain('dining-table')
  })

  it('jumlasiz kartada cloze yaratilmaydi', () => {
    const noSentence = makeCard({ id: 'en:water', word: 'water', repetitions: 2 })

    expect(findCloze(noSentence, [noSentence, ...POOL])).toBeNull()
  })

  it('so‘z jumlada topilmasa cloze yaratilmaydi', () => {
    // Turlangan shakl ("drinks" ≠ "drink") — bo'sh joy qoldirib bo'lmaydi
    const mismatch = makeCard({
      id: 'en:drink',
      word: 'drink',
      translation: 'ichmoq',
      repetitions: 2,
      sentence: 'She drinks tea',
      sentenceTranslation: 'U choy ichadi',
    })

    expect(findCloze(mismatch, [mismatch, ...POOL])).toBeNull()
  })

  it('arabcha harakatlar farq qilsa ham topiladi', () => {
    // Lug'atda so'z harakatli, jumlada esa harakatsiz yoziladi — bu arab
    // matnlarida odatiy hol va cloze mashqini to'sib qo'ymasligi kerak
    const salam = makeCard({
      id: 'ar:marhaban',
      word: 'مَرْحَبًا',
      translation: 'salom',
      language: 'ar',
      repetitions: 2,
      sentence: 'مرحبا يا صديقي',
      sentenceTranslation: 'Salom, do‘stim',
    })

    const arabicPool = POOL.map((card) => ({ ...card, language: 'ar' as const }))
    const cloze = findCloze(salam, [salam, ...arabicPool])

    expect(cloze).not.toBeNull()
    expect(cloze!.prompt).toContain('___')
  })

  it('arab morfologiyasi: artikl, egalik qo‘shimchasi va fe’l shaxsi bilan ham topiladi', () => {
    /*
     * Lug'atdagi shakl: كِتَاب, أَب, يَأْكُل. Jumlada: الْكِتَابَ (artikl),
     * أَبِي (egalik), نَأْكُلُ (biz shakli). Usiz arab A1 kartalarining
     * uchdan ikkisiga cloze chiqmasdi (o'lchandi: 137/433 → 168/433).
     */
    const arabicPool = POOL.map((card) => ({ ...card, language: 'ar' as const }))
    const cases: Array<[string, string, string]> = [
      ['كِتَاب', 'أَقْرَأُ الْكِتَابَ', 'أَقْرَأُ ___'],
      ['أَب', 'أَبِي يَعْمَلُ هُنَا', '___ يَعْمَلُ هُنَا'],
      ['يَأْكُل', 'نَأْكُلُ مَعًا', '___ مَعًا'],
      ['عَيْن', 'أَغْمِضْ عَيْنَيْكَ', 'أَغْمِضْ ___'],
    ]

    for (const [word, sentence, expected] of cases) {
      const card = makeCard({
        id: `ar:${word}`,
        word,
        translation: 'x',
        language: 'ar',
        repetitions: 2,
        sentence,
        sentenceTranslation: 'tarjima',
      })
      const cloze = findCloze(card, [card, ...arabicPool])

      expect(cloze, word).not.toBeNull()
      expect(cloze!.prompt).toBe(expected)
    }
  })

  it('lotin so‘zida arab qo‘shimcha qoidasi ISHLAMAYDI — "cat" "cats" ichida bo‘shliq bo‘lmaydi', () => {
    const cat = makeCard({
      id: 'en:cat',
      word: 'cat',
      translation: 'mushuk',
      repetitions: 2,
      sentence: 'The cats sleep',
      sentenceTranslation: 'Mushuklar uxlaydi',
    })

    expect(findCloze(cat, [cat, ...POOL])).toBeNull()
  })
})

describe('generateExercise — harfma-harf (spelling)', () => {
  /** rep>=4 pog'onasida spelling qidiramiz */
  function findSpelling(card: CardRecord, pool: CardRecord[]) {
    for (let seed = 1; seed < 60; seed += 1) {
      const exercise = generateExercise({ card, pool, allowAudio: false, random: seededRandom(seed) })
      if (exercise.type === 'spelling') return exercise
    }
    return null
  }

  it('harflar — so‘z harflarining aralashmasi, javob so‘zning o‘zi', () => {
    const water = makeCard({ id: 'en:water', word: 'water', translation: 'suv', repetitions: 4 })
    const spelling = findSpelling(water, [water, ...POOL])

    expect(spelling).not.toBeNull()
    expect(spelling!.answer).toBe('water')
    expect(spelling!.prompt).toBe('suv')
    expect([...spelling!.letters].sort().join('')).toBe([...'water'].sort().join(''))
  })

  it('arab so‘zida spelling yaratilmaydi (harflar ajralganda shakli o‘zgaradi)', () => {
    const arabic = makeCard({
      id: 'ar:ma',
      word: 'ماء',
      translation: 'suv',
      language: 'ar',
      repetitions: 4,
    })

    expect(findSpelling(arabic, [arabic, ...POOL])).toBeNull()
  })

  it('juda uzun so‘zda spelling yaratilmaydi', () => {
    const long = makeCard({
      id: 'en:refrigerator',
      word: 'refrigerator',
      translation: 'muzlatgich',
      repetitions: 4,
    })

    expect(findSpelling(long, [long, ...POOL])).toBeNull()
  })

  it('ko‘p so‘zli iborada spelling yaratilmaydi', () => {
    const phrase = makeCard({
      id: 'en:goodmorning',
      word: 'good day',
      translation: 'xayrli kun',
      repetitions: 4,
    })

    expect(findSpelling(phrase, [phrase, ...POOL])).toBeNull()
  })
})

describe('generateExercise — juft topish (matching)', () => {
  /** rep>=1 pog'onasida matching qidiramiz */
  function findMatching(card: CardRecord, pool: CardRecord[]) {
    for (let seed = 1; seed < 60; seed += 1) {
      const exercise = generateExercise({ card, pool, allowAudio: false, random: seededRandom(seed) })
      if (exercise.type === 'matching') return exercise
    }
    return null
  }

  it('5 noyob juft chiqadi va joriy karta ichida bo‘ladi', () => {
    const card = makeCard({ repetitions: 1 })
    const matching = findMatching(card, POOL)

    expect(matching).not.toBeNull()
    expect(matching!.pairs).toHaveLength(MATCHING_SIZE)

    const ids = matching!.pairs.map((pair) => pair.cardId)
    expect(new Set(ids).size).toBe(MATCHING_SIZE)
    expect(ids).toContain(card.id)
  })

  it('har juftda so‘z va tarjimasi bir kartadan olinadi', () => {
    const matching = findMatching(makeCard({ repetitions: 1 }), POOL)

    for (const pair of matching!.pairs) {
      const source = POOL.find((c) => c.id === pair.cardId)
      expect(pair.word).toBe(source!.word)
      expect(pair.translation).toBe(source!.translation)
    }
  })

  it('to‘plamda yetarli karta bo‘lmasa matching yaratilmaydi', () => {
    const small = POOL.slice(0, 2)

    expect(findMatching(small[0], small)).toBeNull()
  })

  it('sheriklar berilsa juftlar FAQAT ulardan olinadi — begona so‘z kirmaydi', () => {
    /*
     * 1-darsda 4 ta so'z bor. Juftlar butun lug'atdan olinsa bola hali
     * o'rgatilmagan so'zni juftlashga majbur bo'lar, u so'z esa
     * baholanib "takrorlash" navbatiga tushib qolardi.
     */
    const partners = POOL.slice(0, 4)
    const card = { ...partners[0]!, repetitions: 1 }

    for (let seed = 1; seed < 40; seed += 1) {
      const exercise = generateExercise({
        card,
        pool: POOL,
        partners,
        allowAudio: false,
        random: seededRandom(seed),
      })
      if (exercise.type !== 'matching') continue

      const ids = exercise.pairs.map((pair) => pair.cardId)
      expect(ids).toHaveLength(4)
      for (const id of ids) expect(partners.some((item) => item.id === id)).toBe(true)
      return
    }

    throw new Error('matching chiqmadi')
  })

  it('sheriklar juda kam bo‘lsa to‘plamdan to‘ldiriladi', () => {
    const partners = POOL.slice(0, 2)
    const card = { ...partners[0]!, repetitions: 1 }

    for (let seed = 1; seed < 40; seed += 1) {
      const exercise = generateExercise({
        card,
        pool: POOL,
        partners,
        allowAudio: false,
        random: seededRandom(seed),
      })
      if (exercise.type !== 'matching') continue

      expect(exercise.pairs).toHaveLength(MATCHING_SIZE)
      return
    }

    throw new Error('matching chiqmadi')
  })
})

describe('generateExercise — cloze lotin bo‘lmagan yozuvlarda', () => {
  /** Ladder tasodifiy tanlaydi — cloze chiqqan urug'ni qidiramiz */
  function findCloze(card: CardRecord, pool: CardRecord[]) {
    for (let seed = 1; seed < 60; seed += 1) {
      const exercise = generateExercise({ card, pool, allowAudio: false, random: seededRandom(seed) })
      if (exercise.type === 'cloze') return exercise
    }
    return null
  }

  it('rus tilida bo‘sh joy qoldiriladi', () => {
    const water = makeCard({
      id: 'ru:voda',
      word: 'вода',
      translation: 'suv',
      language: 'ru',
      repetitions: 2,
      sentence: 'Это холодная вода',
      sentenceTranslation: 'Bu sovuq suv',
    })
    const pool = [
      water,
      makeCard({ id: 'ru:hleb', word: 'хлеб', translation: 'non', language: 'ru' }),
      makeCard({ id: 'ru:chai', word: 'чай', translation: 'choy', language: 'ru' }),
    ]

    const cloze = findCloze(water, pool)

    expect(cloze).not.toBeNull()
    expect(cloze!.prompt).toBe('Это холодная ___')
  })

  it('arab tilida bo‘sh joy qoldiriladi', () => {
    // `\b` faqat ASCII harflar bilan ishlaydi — arab yozuvida u hech qachon
    // mos kelmasdi va cloze umuman yaratilmasdi
    const book = makeCard({
      id: 'ar:kitab',
      word: 'كِتَابٌ',
      translation: 'kitob',
      language: 'ar',
      repetitions: 2,
      sentence: 'هَذَا كِتَابٌ',
      sentenceTranslation: 'Bu kitob',
    })
    const pool = [
      book,
      makeCard({ id: 'ar:qalam', word: 'قَلَمٌ', translation: 'qalam', language: 'ar' }),
      makeCard({ id: 'ar:bab', word: 'بَابٌ', translation: 'eshik', language: 'ar' }),
    ]

    const cloze = findCloze(book, pool)

    expect(cloze).not.toBeNull()
    expect(cloze!.prompt).toBe('هَذَا ___')
  })

  it('so‘zning BO‘LAGI bo‘sh joy bilan almashtirilmaydi', () => {
    // "чай" so'zi "чайник" ichida uchraydi — bu mos kelish emas
    const tea = makeCard({
      id: 'ru:chai',
      word: 'чай',
      translation: 'choy',
      language: 'ru',
      repetitions: 2,
      sentence: 'Там стоит чайник',
      sentenceTranslation: 'U yerda choynak turibdi',
    })
    const pool = [tea, makeCard({ id: 'ru:hleb', word: 'хлеб', translation: 'non', language: 'ru' })]

    expect(findCloze(tea, pool)).toBeNull()
  })
})

describe('mashq identifikatori', () => {
  it('bosqichni ham o‘z ichiga oladi', () => {
    // Bir karta seansda bir necha marta chiqadi. Id bir xil qolsa,
    // React eski mashqni qayta ishlatib, kiritilgan javob va fokus
    // yangi savolga o'tib ketardi.
    const card = makeCard({ repetitions: 0 })

    const first = generateExercise({
      card,
      pool: POOL,
      allowAudio: false,
      stage: 0,
      random: seededRandom(1),
    })
    const second = generateExercise({
      card,
      pool: POOL,
      allowAudio: false,
      stage: 1,
      random: seededRandom(1),
    })

    expect(first.id).not.toBe(second.id)
  })
})

describe('gap ichida (cloze) — yechilishi', () => {
  /** Cloze pog'onasiga tushadigan karta: jumlada so'zning o'zi bor */
  const clozeCard = (overrides: Partial<CardRecord> = {}) =>
    makeCard({
      id: 'en:water',
      word: 'water',
      translation: 'suv',
      sentence: 'I drink water every day.',
      sentenceTranslation: 'Men har kuni suv ichaman.',
      // Cloze DIFFICULTY_LADDER'da faqat 2–3 takrorlashda uchraydi
      repetitions: 2,
      ...overrides,
    })

  const POOL = [
    makeCard({ id: 'en:bread', word: 'bread', translation: 'non' }),
    makeCard({ id: 'en:tea', word: 'tea', translation: 'choy' }),
  ]

  /** Shu pog'onada chiqishi MUMKIN bo'lgan barcha mashq turlari */
  const typesFor = (card: CardRecord) =>
    new Set(
      // `random` butun oraliq bo'ylab yuriladi: tur tasodifiy tanlanadi
      [0, 0.34, 0.67, 0.99].map(
        (value) =>
          generateExercise({
            card,
            pool: [card, ...POOL],
            allowAudio: false,
            random: () => value,
          }).type,
      ),
    )

  it('tarjima BOR bo‘lsa cloze chiqishi mumkin', () => {
    expect(typesFor(clozeCard())).toContain('cloze')
  })

  it('jumla tarjimasi YO‘Q bo‘lsa cloze umuman chiqmaydi', () => {
    // Usiz foydalanuvchi jumla ma'nosini bilmay, to'rt xorijiy so'zdan
    // qaysi biri mos kelishini faqat TAXMIN qilardi
    expect(typesFor(clozeCard({ sentenceTranslation: undefined }))).not.toContain('cloze')
  })
})

describe('excludeTypes — mashq turini chetlash', () => {
  const CARD = makeCard({
    id: 'en:water',
    word: 'water',
    translation: 'suv',
    repetitions: 1,
    sentence: 'I drink water.',
    sentenceTranslation: 'Men suv ichaman.',
  })
  const POOL = [
    CARD,
    makeCard({ id: 'en:bread', word: 'bread', translation: 'non' }),
    makeCard({ id: 'en:tea', word: 'tea', translation: 'choy' }),
  ]

  /** Butun tasodif oralig'ida chiqishi mumkin bo'lgan turlar */
  const typesFor = (excludeTypes: ExerciseType[]) =>
    new Set(
      [0, 0.34, 0.67, 0.99].map(
        (value) =>
          pickExerciseType({
            card: CARD,
            pool: POOL,
            allowAudio: true,
            excludeTypes,
            random: () => value,
          }),
      ),
    )

  it('chetlangan tur QAYTMAYDI', () => {
    expect(typesFor([])).toContain('recognition')
    expect(typesFor(['recognition'])).not.toContain('recognition')
  })

  it('barcha turlar chetlansa ham mashq BERILADI', () => {
    /*
     * Aks holda so'z hech qanday mashq ololmay, seans o'sha yerda
     * tiqilib qolardi — foydalanuvchi uchun ilova "qotgan" bo'lardi.
     */
    const types = typesFor(['recognition', 'listening', 'matching'])

    expect(types.size).toBeGreaterThan(0)
  })
})

describe('preferType — zaif ko‘nikmaga yo‘naltirish', () => {
  const CARD = makeCard({ id: 'en:water', word: 'water', translation: 'suv', repetitions: 1 })
  const POOL = [CARD, makeCard({ id: 'en:bread', word: 'bread', translation: 'non' })]

  /**
   * Ketma-ket qiymat beruvchi tasodif manbai.
   *
   * Bitta doimiy qiymat YARAMAYDI: funksiya ikki marta `random()`
   * chaqiradi (avval "zaif turni beraylikmi?", so'ng "qaysi turni?")
   * va doimiy manba bu ikki qarorni sun'iy bog'lab qo'yardi.
   */
  const sequence = (...values: number[]) => {
    let index = 0
    return () => values[Math.min(index++, values.length - 1)]!
  }

  const typeWith = (random: () => number, preferType: ExerciseType) =>
    pickExerciseType({ card: CARD, pool: POOL, allowAudio: true, preferType, random })

  it('birinchi tasodif yarmidan KICHIK bo‘lsa zaif tur beriladi', () => {
    expect(typeWith(sequence(0.1), 'listening')).toBe('listening')
  })

  it('birinchi tasodif yarmidan KATTA bo‘lsa odatdagi tanlov ishlaydi', () => {
    /*
     * Har safar eng yomon mashqni berish bolani zeriktiradi va
     * o'zlashtirish qoidasi ikki XIL turni talab qiladi — bitta turga
     * qadalib qolish so'zni hech qachon o'zlashtirmasdi.
     */
    expect(typeWith(sequence(0.9, 0.0), 'listening')).toBe('recognition')
  })
})

describe('forceType — turni majburan belgilash', () => {
  const CARD = makeCard({ id: 'en:water', word: 'water', translation: 'suv', repetitions: 9 })
  const POOL = [CARD, makeCard({ id: 'en:bread', word: 'bread', translation: 'non' })]

  it('pog‘ona yuqori bo‘lsa ham berilgan tur qaytadi', () => {
    /*
     * `repetitions: 9` da odatdagi tanlov yozma mashqlarni beradi.
     * O'yin uchun esa faqat tanib olish kerak — aks holda 60 soniyalik
     * poygada bola klaviatura bilan ovora bo'lardi.
     */
    const types = new Set(
      [0, 0.3, 0.6, 0.9].map(
        (value) =>
          pickExerciseType({
            card: CARD,
            pool: POOL,
            allowAudio: false,
            forceType: 'recognition',
            random: () => value,
          }),
      ),
    )

    expect([...types]).toEqual(['recognition'])
  })

  it('tur MUMKIN bo‘lmasa majburlash bekor qilinadi', () => {
    // Kartada jumla yo'q — "jumla tuzish" yaratib bo'lmaydi
    const type = pickExerciseType({
      card: CARD,
      pool: POOL,
      allowAudio: false,
      forceType: 'construction',
      random: () => 0,
    })

    expect(type).not.toBe('construction')
  })
})

describe('pickActiveRecallType — faol eslash', () => {
  it('faqat so‘zni o‘zi chiqaradigan turlar (variant tanlash yo‘q)', async () => {
    const { pickActiveRecallType, ACTIVE_RECALL_TYPES } = await import('./generate')
    const base = {
      id: 'en:apple',
      word: 'apple',
      translation: 'olma',
      language: 'en' as const,
      interval: 0,
      repetitions: 0,
      easeFactor: 2.5,
      dueDate: 0,
      createdAt: 0,
      lastReviewedAt: null,
      totalReviews: 1,
      lapses: 0,
      sentence: 'I eat an apple',
      sentenceTranslation: 'Men olma yeyman',
    }
    const others = ['pear', 'plum', 'fig'].map((word) => ({ ...base, id: `en:${word}`, word, translation: word }))
    let seed = 1
    const random = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280)
    const types = new Set(
      Array.from({ length: 60 }, () =>
        pickActiveRecallType({ card: base, pool: [base, ...others], allowAudio: true }, random),
      ),
    )

    for (const type of types) expect(ACTIVE_RECALL_TYPES).toContain(type)
    expect(types.has('construction')).toBe(true)
    expect(types.has('recall')).toBe(true)
  })
})

describe('pickExerciseType — oqim siljishi', () => {
  const base = {
    id: 'en:apple',
    word: 'apple',
    translation: 'olma',
    language: 'en' as const,
    interval: 0,
    repetitions: 0,
    easeFactor: 2.5,
    dueDate: 0,
    createdAt: 0,
    lastReviewedAt: null,
    totalReviews: 1,
    lapses: 0,
  }
  const pool = ['pear', 'plum', 'fig', 'kiwi'].map((word) => ({ ...base, id: `en:${word}`, word, translation: word }))

  it('qiyinroq: yangi so‘zda ham yozma eslash pog‘onasi', async () => {
    const { pickExerciseType } = await import('./generate')
    const type = pickExerciseType({ card: base, pool, allowAudio: false, difficultyOffset: 4, random: () => 0 })
    expect(['recall', 'construction', 'spelling']).toContain(type)
  })

  it('osonroq: bitirilgan so‘zda ham tanib olishga tushadi', async () => {
    const { pickExerciseType } = await import('./generate')
    const mature = { ...base, repetitions: 1 }
    const type = pickExerciseType({ card: mature, pool, allowAudio: false, difficultyOffset: -1, random: () => 0 })
    expect(type).toBe('recognition')
  })
})
