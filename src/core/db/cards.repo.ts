import { appendRecall, applyModifier, measuredRetention, tuneModifier } from '@/core/adaptive'
import { addDays, startOfDay } from '@/lib/date'
import Dexie from 'dexie'
import type { ExerciseType, Grade, LanguageCode } from '@/core/types'
import { createCard, makeCardId, PASSING_GRADE, reviewSrsState, type NewCardInput } from '@/core/srs'
import { db } from './db'
import { MATURE_INTERVAL_DAYS, type CardRecord } from './schema'

/** Kartani bazaga yozishga tayyorlash uchun qo'shimcha ma'lumot */
export interface NewCardRecordInput extends NewCardInput {
  topic?: string
  level?: CardRecord['level']
  sentence?: string
  sentenceTranslation?: string
}

/** `NewCardInput` → to'liq `CardRecord` */
function toRecord(input: NewCardRecordInput, now: number): CardRecord {
  return {
    ...createCard(input, now),
    createdAt: now,
    lastReviewedAt: null,
    totalReviews: 0,
    lapses: 0,
    topic: input.topic,
    level: input.level,
    sentence: input.sentence,
    sentenceTranslation: input.sentenceTranslation,
  }
}

/**
 * Bazada hali mavjud bo'lmagan kartalarni qo'shadi va qo'shilganlar sonini
 * qaytaradi.
 *
 * Nega "mavjudini tekshirib" qo'shamiz: agar oddiy `bulkPut` ishlatilsa,
 * kontent qayta yuklanganda foydalanuvchining takrorlash progressi
 * (interval, easeFactor) nolga qaytib ketardi. Bu funksiya idempotent —
 * necha marta chaqirilsa ham natija bir xil.
 */
export async function addMissingCards(
  inputs: NewCardRecordInput[],
  now: number = Date.now(),
): Promise<number> {
  if (inputs.length === 0) return 0

  return db.transaction('rw', db.cards, async () => {
    const ids = inputs.map((input) => input.id ?? makeCardId(input.language, input.word))
    const existing = await db.cards.bulkGet(ids)

    // Bazada yo'q VA shu chaqiruv ichida hali uchramagan kartalar.
    // Ikkinchi shart muhim: kontent faylida bir so'z ikki marta yozilgan
    // bo'lsa (`Book` va `book` bir xil id beradi), aks holda qaytariladigan
    // son haqiqiy qo'shilganidan ko'p chiqardi.
    const seenIds = new Set<string>()
    const missing: CardRecord[] = []

    inputs.forEach((input, index) => {
      const id = ids[index]
      if (existing[index] !== undefined || seenIds.has(id)) return

      seenIds.add(id)
      missing.push(toRecord({ ...input, id }, now))
    })

    if (missing.length > 0) {
      await db.cards.bulkPut(missing)
    }

    return missing.length
  })
}

/** Kontent yangilanganda ustiga yozilishi mumkin bo'lgan maydonlar */
const CONTENT_FIELDS = ['topic', 'level', 'sentence', 'sentenceTranslation'] as const

/**
 * MAVJUD kartalarning kontent maydonlarini yangilaydi va o'zgartirilganlar
 * sonini qaytaradi.
 *
 * NEGA KERAK: `addMissingCards` faqat yangi kartani qo'shadi. Kontent
 * takomillashganda (masalan import qilingan arab so'zlariga "gap ichida"
 * mashqi uchun jumla biriktirilganda) yaxshilanish faqat ilovani YANGI
 * o'rnatganlarga yetib borardi — eski foydalanuvchilar eski kartalari
 * bilan qolib ketardi.
 *
 * NEGA `bulkPut` EMAS: u SM-2 holatini (interval, easeFactor, dueDate,
 * repetitions) ham qayta yozadi va foydalanuvchining oylar davomidagi
 * takrorlash progressini nolga qaytarardi. Shuning uchun bu yerda faqat
 * kontent maydonlari ko'chiriladi.
 */
export async function syncCardContent(inputs: NewCardRecordInput[]): Promise<number> {
  if (inputs.length === 0) return 0

  return db.transaction('rw', db.cards, async () => {
    const ids = inputs.map((input) => input.id ?? makeCardId(input.language, input.word))
    const existing = await db.cards.bulkGet(ids)

    const changed: CardRecord[] = []

    inputs.forEach((input, index) => {
      const card = existing[index]
      if (!card) return

      // Faqat haqiqatan farq qilgan kartalar yoziladi: har ochilishda
      // minglab yozuvni behuda yangilash sekin va ma'nosiz
      const differs = CONTENT_FIELDS.some((field) => card[field] !== input[field])
      if (!differs) return

      changed.push({
        ...card,
        topic: input.topic,
        level: input.level,
        sentence: input.sentence,
        sentenceTranslation: input.sentenceTranslation,
      })
    })

    if (changed.length > 0) {
      await db.cards.bulkPut(changed)
    }

    return changed.length
  })
}

/**
 * Kontentdan CHIQARILGAN kartalarni tozalaydi va o'chirilganlar sonini
 * qaytaradi.
 *
 * NEGA KERAK: lug'at sifati yaxshilanganda (masalan darslikdagi shaxs
 * ismlari olib tashlanganda) eski o'rnatishlarda o'sha kartalar qolib
 * ketardi — `addMissingCards` faqat qo'shadi.
 *
 * NEGA FAQAT TAKRORLANMAGANLARI: agar foydalanuvchi so'zni allaqachon
 * o'rgangan bo'lsa, uni jimgina o'chirish uning mehnatini va statistikasini
 * yo'q qilish bo'lardi. Bunday kartalar joyida qoladi — bittasi ortiqcha
 * turgani ziyon qilmaydi, yo'qolgan progress esa qaytmaydi.
 */
export async function pruneRemovedCards(
  language: LanguageCode,
  inputs: NewCardRecordInput[],
): Promise<number> {
  return db.transaction('rw', db.cards, async () => {
    const keep = new Set(
      inputs.map((input) => input.id ?? makeCardId(input.language, input.word)),
    )

    const stale = await db.cards
      .where('language')
      .equals(language)
      .filter((card) => !keep.has(card.id) && card.totalReviews === 0)
      .primaryKeys()

    if (stale.length > 0) {
      await db.cards.bulkDelete(stale)
    }

    return stale.length
  })
}

/**
 * Karta kamida bir marta mashq qilinganmi.
 *
 * `repetitions > 0` EMAS: xato javobdan keyin u nolga qaytadi, lekin karta
 * yangi bo'lib qolmaydi.
 */
function isSeen(card: CardRecord): boolean {
  return card.totalReviews > 0
}

/**
 * Keyingi takrorlash vaqti (hozirdan keyingi eng yaqin `dueDate`).
 * Takrorlanadigan karta qolmaganda "yana qachon kelish kerak" deb
 * ko'rsatish uchun. Kartalar tugagan bo'lsa `null`.
 */
export async function getNextDueDate(
  language: LanguageCode,
  now: number = Date.now(),
): Promise<number | null> {
  const next = await db.cards
    .where('[language+dueDate]')
    .between([language, now], [language, Dexie.maxKey], false, true)
    .filter(isSeen)
    .first()

  return next?.dueDate ?? null
}

/**
 * Shu tildagi kartalar SONI.
 *
 * `getAllCards().length` dan farqi — yozuvlar o'qilmaydi, faqat indeks
 * bo'yicha sanaladi. Ilova ochilishida "baza bo'shmi" degan savolga
 * javob berish uchun ishlatiladi, u yerda mingta kartani xotiraga
 * ko'chirish ortiqcha bo'lardi.
 */
export function countCards(language: LanguageCode): Promise<number> {
  return db.cards.where('language').equals(language).count()
}

/** Shu tildagi barcha kartalar */
export function getAllCards(language: LanguageCode): Promise<CardRecord[]> {
  return db.cards.where('language').equals(language).toArray()
}

/** Bitta kartani id bo'yicha olish */
export function getCard(cardId: string): Promise<CardRecord | undefined> {
  return db.cards.get(cardId)
}

/**
 * Kartaga baho qo'yish: SM-2 hisobi + statistika yangilanishi.
 *
 * Butun amal bitta tranzaksiyada bajariladi — o'qish va yozish orasida
 * boshqa yozuv oralab kirib, natijani buzib qo'ymasligi uchun.
 */
export async function gradeCard(
  cardId: string,
  grade: Grade,
  now: number = Date.now(),
  options: {
    /**
     * Bu javob XOTIRA SINOVImi — moslashuv dvigateli uchun o'lchansinmi.
     * Faqat haqiqiy mashq (SessionRunner) `true` beradi: o'yinlarda xato
     * ham "o'tdi" bahosini oladi va o'lchovni buzardi.
     */
    measure?: boolean
  } = {},
): Promise<CardRecord> {
  return db.transaction('rw', db.cards, db.profile, async () => {
    const existing = await db.cards.get(cardId)
    if (!existing) {
      throw new Error(`Karta topilmadi: ${cardId}`)
    }

    const profile = await db.profile.get('me')
    const adaptive = profile?.adaptive ?? {}
    const modifier = adaptive.intervalModifier ?? 1

    const failed = grade < PASSING_GRADE
    const next = reviewSrsState(existing, grade, now)
    /*
     * O'ZINI SOZLAYDIGAN ORALIQ: bitirilgan so'zlar oralig'i foydalanuvchining
     * haqiqiy eslash darajasiga moslab cho'ziladi yoki qisqartiriladi.
     */
    const interval = failed ? next.interval : applyModifier(next.interval, existing.repetitions, modifier)
    const updated: CardRecord = {
      ...existing,
      ...next,
      interval,
      dueDate: addDays(startOfDay(now), interval),
      lastReviewedAt: now,
      firstSeenAt: existing.firstSeenAt ?? (existing.totalReviews === 0 ? now : undefined),
      totalReviews: existing.totalReviews + 1,
      lapses: failed ? existing.lapses + 1 : existing.lapses,
    }

    await db.cards.put(updated)

    /*
     * HAQIQIY XOTIRA SINOVI: so'z avval o'rganilgan (repetitions ≥ 1) va
     * muddati kelgan. Yangi so'zni birinchi ko'rish yoki muddatidan oldin
     * takrorlash sinov emas — ular natijani sun'iy yaxshilardi.
     */
    if (options.measure && profile && existing.repetitions >= 1 && existing.dueDate <= now) {
      const recallLog = appendRecall(adaptive.recallLog ?? [], !failed)
      const tuned = tuneModifier(recallLog, modifier)
      const history = adaptive.modifierHistory ?? []
      await db.profile.put({
        ...profile,
        adaptive: {
          ...adaptive,
          recallLog,
          intervalModifier: tuned,
          modifierHistory:
            tuned !== modifier
              ? [...history, { at: now, value: tuned, retention: measuredRetention(recallLog) ?? 0 }].slice(-20)
              : history,
        },
      })
    }

    return updated
  })
}

/**
 * Kartaga mnemonik assotsiatsiya yozish (TZ 3.3, Keyword Method).
 *
 * Bo'sh satr berilsa mnemonika o'chiriladi. Mnemonika takrorlash paytida
 * — aynan xato qilingan lahzada — ko'rsatiladi, chunki assotsiatsiya
 * eng ko'p kerak bo'ladigan payt shu.
 */
export async function setMnemonic(cardId: string, mnemonic: string): Promise<void> {
  const trimmed = mnemonic.trim()

  const updated = await db.cards.update(cardId, {
    mnemonic: trimmed.length > 0 ? trimmed : undefined,
    mnemonicAt: trimmed.length > 0 ? Date.now() : undefined,
  })

  if (updated === 0) {
    throw new Error(`Karta topilmadi: ${cardId}`)
  }
}

/** Profil va bosh ekran uchun statistika */
export interface LanguageStats {
  /** Jami kartalar */
  total: number
  /** Hozir takrorlashga tayyor */
  due: number
  /** Hali bir marta ham ko'rilmagan */
  fresh: number
  /** O'rganilmoqda (kamida bir marta to'g'ri, lekin hali mustahkam emas) */
  learning: number
  /** Mustahkam yodlangan (interval ≥ 21 kun) */
  mature: number
}

/**
 * Statistika XOTIRADAGI kartalardan hisoblanadi.
 *
 * Alohida sof funksiya, chunki bosh ekran kartalarni O'QUV YO'LI uchun
 * baribir o'qiydi. Ilgari `getLanguageStats` ularni ikkinchi marta
 * o'qirdi — bitta ekran uchun butun jadval ikki marta skanerlanardi.
 */
export function computeLanguageStats(
  cards: CardRecord[],
  now: number = Date.now(),
): LanguageStats {
  const stats: LanguageStats = { total: cards.length, due: 0, fresh: 0, learning: 0, mature: 0 }

  for (const card of cards) {
    // "Takrorlash" faqat KO'RILGAN kartalar haqida — yangilari `fresh` da
    if (card.dueDate <= now && isSeen(card)) stats.due += 1

    // "fresh" — hech qachon ko'rilmagan. `repetitions === 0` emas, chunki
    // xato javobdan keyin repetitions nolga qaytadi, lekin karta yangi emas.
    if (card.totalReviews === 0) stats.fresh += 1
    else if (card.interval >= MATURE_INTERVAL_DAYS) stats.mature += 1
    else stats.learning += 1
  }

  return stats
}

/** Statistika — kartalarni o'zi o'qib hisoblaydi */
export async function getLanguageStats(
  language: LanguageCode,
  now: number = Date.now(),
): Promise<LanguageStats> {
  return computeLanguageStats(await getAllCards(language), now)
}

/**
 * Barcha tillar bo'yicha yig'ma ko'rsatkichlar — nishonlar uchun.
 *
 * Nishonlar tilga bog'liq emas: "100 so'z yodlandi" yutug'i uch tilda
 * 40+30+30 so'z o'rgangan foydalanuvchiga ham berilishi kerak.
 */
export async function getGlobalCardStats(): Promise<{
  total: number
  /** Kamida bir marta mashq qilingan so'zlar */
  learned: number
  /** Mustahkam yodlangan so'zlar (interval ≥ 21 kun) */
  mature: number
}> {
  /*
   * Uchala son INDEKS bo'yicha sanaladi — yozuvlar o'qilmaydi.
   *
   * Ilgari bu yerda butun jadval xotiraga ko'chirilardi va bu HAR SEANS
   * OXIRIDA bajarilardi (`finalizeSession` nishonlarni qayta hisoblaydi).
   * Bir necha til o'rganayotgan foydalanuvchida bu 10 000 dan ortiq
   * yozuvni o'qish degani edi.
   */
  const [total, learned, mature] = await Promise.all([
    db.cards.count(),
    db.cards.where('totalReviews').above(0).count(),
    db.cards.where('interval').aboveOrEqual(MATURE_INTERVAL_DAYS).count(),
  ])

  return { total, learned, mature }
}

/** Barcha kartalarni o'chirish (testlar va "progressni tozalash" uchun) */
export async function clearAllCards(): Promise<void> {
  await db.cards.clear()
}

/**
 * Mashq turi kesimidagi natijani yozadi.
 *
 * NEGA ALOHIDA FUNKSIYA: bu SM-2 dan mustaqil o'lchov. `gradeCard`
 * so'zning QACHON qaytishini hisoblaydi, bu esa QAYSI KO'NIKMA
 * oqsayotganini yozadi — bola so'zni tanishi, lekin yozolmasligi
 * mumkin.
 *
 * Karta topilmasa jimgina qaytadi: statistika o'quv jarayonini
 * to'sib qo'ymasligi kerak.
 */
export async function recordTypeResult(
  cardId: string,
  type: ExerciseType,
  wasWrong: boolean,
): Promise<void> {
  await db.transaction('rw', db.cards, async () => {
    const card = await db.cards.get(cardId)
    if (!card) return

    const previous = card.typeStats?.[type] ?? { seen: 0, wrong: 0 }

    await db.cards.update(cardId, {
      typeStats: {
        ...card.typeStats,
        [type]: { seen: previous.seen + 1, wrong: previous.wrong + (wasWrong ? 1 : 0) },
      },
    })
  })
}
