import { describe, expect, it } from 'vitest'
import { addDays, startOfDay } from '@/lib/date'
import { db } from './db'
import {
  addMissingCards,
  clearAllCards,
  getAllCards,
  getCard,
  getGlobalCardStats,
  getLanguageStats,
  getNextDueDate,
  gradeCard,
  pruneRemovedCards,
  recordTypeResult,
  syncCardContent,
  type NewCardRecordInput,
} from './cards.repo'

const NOW = new Date(2026, 0, 15, 10, 0, 0).getTime()

const EN_WORDS: NewCardRecordInput[] = [
  { word: 'hello', translation: 'salom', language: 'en', topic: 'Salomlashish' },
  { word: 'water', translation: 'suv', language: 'en', topic: 'Ovqat' },
  { word: 'book', translation: 'kitob', language: 'en', topic: 'Maktab' },
]

const RU_WORDS: NewCardRecordInput[] = [
  { word: 'привет', translation: 'salom', language: 'ru', topic: 'Salomlashish' },
]

describe('addMissingCards', () => {
  it('kartalarni qo‘shadi va qo‘shilganlar sonini qaytaradi', async () => {
    const added = await addMissingCards(EN_WORDS, NOW)

    expect(added).toBe(3)
    expect(await getAllCards('en')).toHaveLength(3)
  })

  it('idempotent: qayta chaqirilganda dublikat yaratmaydi', async () => {
    await addMissingCards(EN_WORDS, NOW)
    const secondRun = await addMissingCards(EN_WORDS, NOW)

    expect(secondRun).toBe(0)
    expect(await getAllCards('en')).toHaveLength(3)
  })

  it('mavjud kartaning progressini o‘chirib yubormaydi', async () => {
    await addMissingCards(EN_WORDS, NOW)
    const graded = await gradeCard('en:hello', 4, NOW)
    expect(graded.repetitions).toBe(1)

    // Kontent qayta yuklandi (masalan, ilova yangilangandan keyin)
    await addMissingCards(EN_WORDS, NOW)

    const after = await getCard('en:hello')
    expect(after?.repetitions).toBe(1)
    expect(after?.interval).toBe(1)
  })

  it('faqat yangi so‘zlarni qo‘shadi', async () => {
    await addMissingCards(EN_WORDS, NOW)

    const added = await addMissingCards(
      [...EN_WORDS, { word: 'bread', translation: 'non', language: 'en' }],
      NOW,
    )

    expect(added).toBe(1)
    expect(await getAllCards('en')).toHaveLength(4)
  })

  it('bo‘sh ro‘yxat bilan chaqirilsa hech narsa qilmaydi', async () => {
    expect(await addMissingCards([], NOW)).toBe(0)
  })

  it('bitta chaqiruv ichidagi takroriy so‘zni bir marta sanaydi', async () => {
    // "Hello" va "hello" bir xil id beradi (til:so‘z, kichik harflarda)
    const added = await addMissingCards(
      [
        { word: 'hello', translation: 'salom', language: 'en' },
        { word: 'Hello', translation: 'salom (takror)', language: 'en' },
      ],
      NOW,
    )

    expect(added).toBe(1)
    expect(await getAllCards('en')).toHaveLength(1)
    // Birinchi yozuv saqlanadi, ikkinchisi tashlab yuboriladi
    expect((await getCard('en:hello'))?.translation).toBe('salom')
  })

  it('id `til:so‘z` ko‘rinishida va katta-kichik harfga bog‘liq emas', async () => {
    await addMissingCards([{ word: 'Hello', translation: 'salom', language: 'en' }], NOW)

    expect(await getCard('en:hello')).toBeDefined()
  })
})

describe('gradeCard', () => {
  it('SM-2 natijasini saqlaydi', async () => {
    await addMissingCards(EN_WORDS, NOW)

    const updated = await gradeCard('en:hello', 4, NOW)

    expect(updated.repetitions).toBe(1)
    expect(updated.interval).toBe(1)
    expect(updated.easeFactor).toBe(2.5)
    expect(updated.dueDate).toBe(addDays(startOfDay(NOW), 1))

    // Bazadagi yozuv ham yangilangan
    expect(await getCard('en:hello')).toEqual(updated)
  })

  it('statistika maydonlarini yangilaydi', async () => {
    await addMissingCards(EN_WORDS, NOW)

    await gradeCard('en:hello', 4, NOW)
    const afterFail = await gradeCard('en:hello', 1, addDays(NOW, 1))

    expect(afterFail.totalReviews).toBe(2)
    expect(afterFail.lapses).toBe(1)
    expect(afterFail.lastReviewedAt).toBe(addDays(NOW, 1))
    expect(afterFail.repetitions).toBe(0)
  })

  it('to‘g‘ri javobda lapses o‘smaydi', async () => {
    await addMissingCards(EN_WORDS, NOW)

    const updated = await gradeCard('en:hello', 3, NOW)

    expect(updated.lapses).toBe(0)
    expect(updated.totalReviews).toBe(1)
  })

  it('mavjud bo‘lmagan karta uchun xato tashlaydi', async () => {
    await expect(gradeCard('en:yoq', 4, NOW)).rejects.toThrow(/topilmadi/)
  })

  it('kontent maydonlariga tegmaydi', async () => {
    await addMissingCards(EN_WORDS, NOW)

    const updated = await gradeCard('en:hello', 4, NOW)

    expect(updated.word).toBe('hello')
    expect(updated.translation).toBe('salom')
    expect(updated.topic).toBe('Salomlashish')
    expect(updated.createdAt).toBe(NOW)
  })
})

describe('getLanguageStats', () => {
  it('bo‘sh bazada barcha ko‘rsatkichlar nol', async () => {
    expect(await getLanguageStats('en', NOW)).toEqual({
      total: 0,
      due: 0,
      fresh: 0,
      learning: 0,
      mature: 0,
    })
  })

  it('kartalarni holati bo‘yicha ajratadi', async () => {
    await addMissingCards(EN_WORDS, NOW)

    // "hello" ni 21 kundan uzun intervalgacha olib chiqamiz:
    // 1 → 6 → 15 → 38 kun
    let at = NOW
    for (let i = 0; i < 4; i += 1) {
      const card = await gradeCard('en:hello', 4, at)
      at = card.dueDate
    }
    // "water" — o'rganilmoqda (interval 1 kun)
    await gradeCard('en:water', 4, NOW)
    // "book" — hali teginilmagan

    const stats = await getLanguageStats('en', NOW)

    expect(stats.total).toBe(3)
    expect(stats.mature).toBe(1) // hello (38 kun)
    expect(stats.learning).toBe(1) // water
    expect(stats.fresh).toBe(1) // book
    // "book" hech qachon ko'rilmagan — u `fresh`, takrorlash navbatida emas
    expect(stats.due).toBe(0)
  })
})

describe('getNextDueDate', () => {
  it('kartalar yo‘q bo‘lsa null', async () => {
    expect(await getNextDueDate('en', NOW)).toBeNull()
  })

  it('barcha kartalar hozir muddatli bo‘lsa null — bu KELAJAKDAGI eng yaqin vaqt', async () => {
    await addMissingCards(EN_WORDS, NOW)

    expect(await getNextDueDate('en', NOW)).toBeNull()
  })

  it('baholangandan keyin ertangi kunni qaytaradi', async () => {
    await addMissingCards(EN_WORDS, NOW)
    await gradeCard('en:hello', 4, NOW)
    await gradeCard('en:water', 4, NOW)
    await gradeCard('en:book', 4, NOW)

    expect(await getNextDueDate('en', NOW)).toBe(addDays(startOfDay(NOW), 1))
  })

  it('eng yaqin kelajakdagi muddatni tanlaydi', async () => {
    await addMissingCards(EN_WORDS, NOW)
    // Uchalasi ham KO'RILGAN — aks holda ular takrorlash navbatiga kirmaydi
    await db.cards.update('en:book', { dueDate: addDays(startOfDay(NOW), 5), totalReviews: 1 })
    await db.cards.update('en:hello', { dueDate: addDays(startOfDay(NOW), 2), totalReviews: 1 })
    await db.cards.update('en:water', { dueDate: addDays(startOfDay(NOW), 9), totalReviews: 1 })

    expect(await getNextDueDate('en', NOW)).toBe(addDays(startOfDay(NOW), 2))
  })

  it('boshqa tilning kartalarini hisobga olmaydi', async () => {
    await addMissingCards(RU_WORDS, NOW)
    await db.cards.update('ru:привет', {
      dueDate: addDays(startOfDay(NOW), 3),
      totalReviews: 1,
    })

    expect(await getNextDueDate('en', NOW)).toBeNull()
    expect(await getNextDueDate('ru', NOW)).toBe(addDays(startOfDay(NOW), 3))
  })
})

describe('getLanguageStats — chegara holatlari', () => {
  it('interval roppa-rosa 21 kun bo‘lsa — "mustahkam"', async () => {
    await addMissingCards(EN_WORDS, NOW)
    await db.cards.update('en:hello', { interval: 21, repetitions: 3, totalReviews: 3 })
    await db.cards.update('en:water', { interval: 20, repetitions: 3, totalReviews: 3 })

    const stats = await getLanguageStats('en', NOW)

    expect(stats.mature).toBe(1) // hello (21 kun)
    expect(stats.learning).toBe(1) // water (20 kun)
  })

  it('unutilgan karta "yangi" emas — u o‘rganilmoqda', async () => {
    await addMissingCards(EN_WORDS, NOW)
    // Bir marta to'g'ri, keyin xato → repetitions 0 ga qaytadi
    await gradeCard('en:hello', 4, NOW)
    const lapsed = await gradeCard('en:hello', 0, addDays(NOW, 1))

    expect(lapsed.repetitions).toBe(0) // repetitions bo'yicha "yangi"ga o'xshaydi
    expect(lapsed.totalReviews).toBe(2) // lekin karta allaqachon ko'rilgan

    const stats = await getLanguageStats('en', NOW)

    expect(stats.fresh).toBe(2) // faqat water va book
    expect(stats.learning).toBe(1) // hello
  })
})

describe('clearAllCards', () => {
  it('barcha tillardagi kartalarni o‘chiradi', async () => {
    await addMissingCards([...EN_WORDS, ...RU_WORDS], NOW)

    await clearAllCards()

    expect(await getAllCards('en')).toHaveLength(0)
    expect(await getAllCards('ru')).toHaveLength(0)
  })
})

describe('syncCardContent', () => {
  it('mavjud kartaga yangi jumlani qo‘shadi', async () => {
    // Kontent yangilanganda ("gap ichida" mashqi uchun jumla qo'shildi)
    // u ALLAQACHON o'rnatilgan foydalanuvchilarga ham yetib borishi kerak
    await addMissingCards([{ word: 'hello', translation: 'salom', language: 'en' }], NOW)

    const updated = await syncCardContent([
      { word: 'hello', translation: 'salom', language: 'en', sentence: 'Say hello to her' },
    ])

    expect(updated).toBe(1)
    expect((await getCard('en:hello'))?.sentence).toBe('Say hello to her')
  })

  it('o‘RGANISH PROGRESSINI buzmaydi', async () => {
    await addMissingCards([{ word: 'hello', translation: 'salom', language: 'en' }], NOW)
    await gradeCard('en:hello', 5)

    const before = await getCard('en:hello')

    await syncCardContent([
      { word: 'hello', translation: 'salom', language: 'en', sentence: 'Say hello to her' },
    ])

    const after = await getCard('en:hello')
    // SM-2 holati daxlsiz qolishi SHART — aks holda kontent yangilanishi
    // foydalanuvchining oylar davomidagi mehnatini nolga qaytarardi
    expect(after?.interval).toBe(before?.interval)
    expect(after?.repetitions).toBe(before?.repetitions)
    expect(after?.easeFactor).toBe(before?.easeFactor)
    expect(after?.dueDate).toBe(before?.dueDate)
    expect(after?.totalReviews).toBe(before?.totalReviews)
  })

  it('o‘zgarmagan kartaga tegmaydi', async () => {
    await addMissingCards(
      [{ word: 'hello', translation: 'salom', language: 'en', sentence: 'Say hello to her' }],
      NOW,
    )

    const updated = await syncCardContent([
      { word: 'hello', translation: 'salom', language: 'en', sentence: 'Say hello to her' },
    ])

    // Har ochilishda bazani behuda yozish shart emas
    expect(updated).toBe(0)
  })

  it('bazada yo‘q kartani yaratmaydi', async () => {
    const updated = await syncCardContent([
      { word: 'ghost', translation: 'arvoh', language: 'en', sentence: 'A ghost appeared' },
    ])

    expect(updated).toBe(0)
    expect(await getCard('en:ghost')).toBeUndefined()
  })
})

describe('pruneRemovedCards', () => {
  it('kontentdan chiqarilgan, hech qachon takrorlanmagan kartani o‘chiradi', async () => {
    // Darslikdagi shaxs ismlari lug'atdan chiqarildi — eski o'rnatishlarda
    // ular baribir qolib ketardi
    await addMissingCards(
      [
        { word: 'hello', translation: 'salom', language: 'en' },
        { word: 'chris', translation: 'Kris', language: 'en' },
      ],
      NOW,
    )

    const removed = await pruneRemovedCards('en', [
      { word: 'hello', translation: 'salom', language: 'en' },
    ])

    expect(removed).toBe(1)
    expect(await getCard('en:chris')).toBeUndefined()
    expect(await getCard('en:hello')).toBeDefined()
  })

  it('TAKRORLANGAN kartaga tegmaydi — mehnat yo‘qolmaydi', async () => {
    await addMissingCards([{ word: 'chris', translation: 'Kris', language: 'en' }], NOW)
    await gradeCard('en:chris', 4)

    const removed = await pruneRemovedCards('en', [])

    // Foydalanuvchi bu so'zni o'rgangan bo'lsa, uni jimgina o'chirish
    // uning progressini yo'q qilish bo'lardi
    expect(removed).toBe(0)
    expect(await getCard('en:chris')).toBeDefined()
  })

  it('boshqa tilning kartalariga tegmaydi', async () => {
    await addMissingCards(RU_WORDS, NOW)

    const removed = await pruneRemovedCards('en', [])

    expect(removed).toBe(0)
    expect(await getCard('ru:привет')).toBeDefined()
  })
})

describe('getGlobalCardStats', () => {
  it('barcha tillar bo‘yicha sanaydi', async () => {
    await addMissingCards(
      [
        { word: 'water', translation: 'suv', language: 'en' },
        { word: 'bread', translation: 'non', language: 'en' },
        { word: 'вода', translation: 'suv-ru', language: 'ru' },
      ],
      NOW,
    )

    // Bittasi mashq qilingan, bittasi mustahkam yodlangan
    const [first, second] = await getAllCards('en')
    await db.cards.update(first.id, { totalReviews: 3, interval: 2 })
    await db.cards.update(second.id, { totalReviews: 9, interval: 30 })

    await expect(getGlobalCardStats()).resolves.toEqual({
      total: 3,
      learned: 2,
      mature: 1,
    })
  })

  it('bo‘sh bazada nollar qaytaradi', async () => {
    await clearAllCards()

    await expect(getGlobalCardStats()).resolves.toEqual({
      total: 0,
      learned: 0,
      mature: 0,
    })
  })
})

describe('recordTypeResult', () => {
  it('to‘g‘ri javob — seen ortadi, wrong ortmaydi', async () => {
    await db.cards.clear()
    await addMissingCards([{ word: 'apple', translation: 'olma', language: 'en' }])

    await recordTypeResult('en:apple', 'recognition', false)
    await recordTypeResult('en:apple', 'recognition', false)

    const card = await db.cards.get('en:apple')

    expect(card?.typeStats?.recognition).toEqual({ seen: 2, wrong: 0 })
  })

  it('xato javob — ikkalasi ham ortadi', async () => {
    await db.cards.clear()
    await addMissingCards([{ word: 'apple', translation: 'olma', language: 'en' }])

    await recordTypeResult('en:apple', 'recall', true)

    expect((await db.cards.get('en:apple'))?.typeStats?.recall).toEqual({ seen: 1, wrong: 1 })
  })

  it('turlar bir-birini O‘CHIRMAYDI', async () => {
    /*
     * Butun `typeStats` obyekti qayta yoziladi, shuning uchun eski
     * turlar ko'chirilishi shart — aks holda har yangi tur oldingisini
     * yo'q qilardi va statistika hech qachon to'planmasdi.
     */
    await db.cards.clear()
    await addMissingCards([{ word: 'apple', translation: 'olma', language: 'en' }])

    await recordTypeResult('en:apple', 'recognition', false)
    await recordTypeResult('en:apple', 'spelling', true)

    const stats = (await db.cards.get('en:apple'))?.typeStats

    expect(stats?.recognition).toEqual({ seen: 1, wrong: 0 })
    expect(stats?.spelling).toEqual({ seen: 1, wrong: 1 })
  })

  it('yo‘q kartada YIQILMAYDI', async () => {
    // Statistika o'quv jarayonini to'sib qo'ymasligi kerak
    await expect(recordTypeResult('en:yoq', 'recall', false)).resolves.toBeUndefined()
  })
})

describe('gradeCard — o‘zini o‘zi sozlaydigan oraliq', () => {
  it('haqiqiy takror natijasi yoziladi; yangi so‘z va o‘yin yozilmaydi', async () => {
    const { db } = await import('./db')
    const { createProfile } = await import('./schema')
    const { addMissingCards, gradeCard } = await import('./cards.repo')
    await db.cards.clear()
    await db.profile.put(createProfile())
    await addMissingCards([{ word: 'apple', translation: 'olma', language: 'en' }], 0)

    // Yangi so'z — sinov emas
    await gradeCard('en:apple', 5, 1_000, { measure: true })
    expect((await db.profile.get('me'))?.adaptive?.recallLog ?? []).toHaveLength(0)

    // Muddati kelgan, o'rganilgan so'z — sinov
    const later = 30 * 24 * 60 * 60 * 1000
    await gradeCard('en:apple', 5, later, { measure: true })
    expect((await db.profile.get('me'))?.adaptive?.recallLog).toEqual([1])

    // O'yin (measure yo'q) — yozilmaydi
    await gradeCard('en:apple', 5, later * 2)
    expect((await db.profile.get('me'))?.adaptive?.recallLog).toEqual([1])
  })

  it('ko‘paytuvchi bitirilgan so‘z oralig‘iga qo‘llanadi', async () => {
    const { db } = await import('./db')
    const { createProfile } = await import('./schema')
    const { addMissingCards, gradeCard } = await import('./cards.repo')
    await db.cards.clear()
    await db.profile.put({ ...createProfile(), adaptive: { intervalModifier: 1.5 } })
    await addMissingCards([{ word: 'pear', translation: 'nok', language: 'en' }], 0)
    await db.cards.update('en:pear', { repetitions: 2, interval: 6, easeFactor: 2.5, dueDate: 0 })

    const updated = await gradeCard('en:pear', 4, 1_000)
    // SM-2: 6 × 2.5 = 15 kun; ×1.5 → 23 (yaxlitlangan)
    expect(updated.interval).toBe(23)
  })
})

describe('gradeCard — firstSeenAt', () => {
  it('birinchi mashqda yoziladi, keyin o‘zgarmaydi', async () => {
    const { db } = await import('./db')
    const { addMissingCards, gradeCard } = await import('./cards.repo')
    await db.cards.clear()
    await addMissingCards([{ word: 'fig', translation: 'anjir', language: 'en' }], 0)

    await gradeCard('en:fig', 5, 1_000)
    await gradeCard('en:fig', 5, 9_000)
    expect((await db.cards.get('en:fig'))?.firstSeenAt).toBe(1_000)
  })
})
