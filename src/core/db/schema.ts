import type { VerbAdaptiveStats } from '@/core/verbs/adaptive'
import type { Card, ExerciseType, LevelCode } from '@/core/types'

/**
 * Bazada saqlanadigan karta.
 *
 * `Card` — TZ'dagi yadro model (algoritm uchun zarur maydonlar).
 * Bu yerdagi qo'shimcha maydonlar statistika va kontentni tartiblash uchun:
 * algoritm ularga tegmaydi.
 */
export interface CardRecord extends Card {
  /** Karta birinchi marta qo'shilgan vaqt */
  createdAt: number
  /** Oxirgi takrorlash vaqti (hali takrorlanmagan bo'lsa null) */
  lastReviewedAt: number | null
  /** Jami takrorlashlar soni (to'g'ri + xato) */
  totalReviews: number
  /** Necha marta unutilgan (baho < 3) — "qiyin so'zlar" ro'yxati uchun */
  lapses: number
  /** Mavzu, masalan "Salomlashish" */
  topic?: string
  /** CEFR darajasi */
  level?: LevelCode
  /**
   * So'z ishlatilgan qisqa jumla — "jumla qurish" mashqi va kontekstli
   * kirish (Krashen, i+1) uchun. Bo'lmasa, o'sha mashq turi o'tkazib
   * yuboriladi.
   */
  sentence?: string
  /** Jumlaning o'zbekcha tarjimasi */
  sentenceTranslation?: string
  /**
   * MASHQ TURI kesimidagi natijalar.
   *
   * Nega kerak: so'zning qiyinligi (`lapses`) qaysi KO'NIKMA
   * oqsayotganini aytmaydi. Bola `apple → olma` ni variantlardan
   * bexato tanishi, lekin uni yozolmasligi mumkin — bular ikki xil
   * xotira. Bu maydon shu farqni ko'rsatadi va mashqni aynan zaif
   * ko'nikmaga yo'naltirishga imkon beradi.
   *
   * Ixtiyoriy: eski kartalarda yo'q va shu holicha ishlaydi.
   */
  typeStats?: Partial<Record<ExerciseType, TypeStat>>
}

/** Bitta mashq turining natijasi */
export interface TypeStat {
  /** Necha marta shu turda so'ralgan */
  seen: number
  /** Shundan nechtasi xato bo'lgan */
  wrong: number
}

/**
 * Karta "yetuk" (mustahkam yodlangan) hisoblanadigan interval chegarasi.
 * 21 kun — o'rta muddatli xotiradan uzoq muddatlisiga o'tish belgisi.
 */
export const MATURE_INTERVAL_DAYS = 21

/**
 * Bir kunlik faoliyat (geymifikatsiya uchun).
 *
 * Kalit — lokal kun boshi timestamp'i. Tillar bo'yicha AJRATILMAYDI:
 * streak va kunlik maqsad odat haqida, foydalanuvchi qaysi tilni
 * mashq qilgani muhim emas.
 */
export interface DailyStat {
  /** Kun boshi (lokal vaqt), birlamchi kalit */
  day: number
  /** Shu kuni to'plangan XP */
  xp: number
  /** Berilgan javoblar soni (takroran chiqqan kartalar ham sanaladi) */
  answered: number
  /** To'g'ri javoblar (kichik imlo xatosi ham shu yerga kiradi) */
  correct: number
  /**
   * Shu kuni mashq qilingan NOYOB kartalar.
   * Kunlik maqsad "20 so'z" shu ro'yxat uzunligi bilan o'lchanadi —
   * bitta so'zni 20 marta takrorlash maqsadni bajarmaydi.
   */
  cardIds: string[]
  /** Kunlik maqsad bonusi berilganmi (ikki marta berilmasligi uchun) */
  goalBonusAwarded: boolean
  /**
   * Shu kuni TO'LIQ tugatilgan darslar soni.
   *
   * Kunlik chaqiriq ("bitta darsni o'zlashtir") shuni o'lchaydi.
   * Ixtiyoriy: eski yozuvlarda yo'q va 0 deb o'qiladi.
   */
  lessonsCompleted?: number
  /**
   * Shu kuni tugatilgan FAOL ESLASH seanslari ("O'zbekchasidan ayt").
   * Mnemonika chek-ro'yxatidagi band shundan avtomatik belgilanadi.
   */
  activeRecallSessions?: number
  /** Kunlik chaqiriq bonusi berilganmi (ikki marta berilmasligi uchun) */
  challengeBonusAwarded?: boolean
  /**
   * SHU KUNGI eng yaxshi o'yin natijalari.
   *
   * Profildagi `gameBests` umrbod rekord. Kunlik chaqiriq ("12 ochko
   * to'plang") uni o'lchasa, bir marta 12 olgan bola har uchinchi kuni
   * o'ynamasdan bonus olaverardi. Chaqiriq BUGUN o'ynalganini talab
   * qiladi — shuning uchun kunlik yozuv alohida.
   */
  gameBests?: Partial<Record<GameId, number>>
  /** Bugungi birinchi g'alaba bonusi berilganmi (kunda bir marta) */
  firstWinAwarded?: boolean
}

/** Foydalanuvchi profili — bazada bitta yozuv */
export interface ProfileRecord {
  /** Har doim 'me' — MVP'da bitta foydalanuvchi */
  id: 'me'
  totalXp: number
  /** Qo'lda ishlatiladigan "streak muzlatish"lar zaxirasi */
  freezesAvailable: number
  /** Muzlatish bilan saqlangan kunlar (kun boshi timestamp'lari) */
  frozenDays: number[]
  /** Oxirgi marta muzlatish berilgan streak qiymati */
  lastFreezeAwardedAtStreak: number
  /** Ochilgan nishonlar id lari */
  unlockedBadges: string[]
  /** Nishon qachon ochilgani */
  badgeUnlockedAt: Record<string, number>
  /** Bitta ham xatosiz tugatilgan seanslar soni */
  perfectSessions: number
  /**
   * Haftalik sayohat: hafta kaliti → olingan pog'onalar (kunlar).
   * Ixtiyoriy: eski profillarda yo'q.
   */
  weeklyQuestClaims?: Record<string, number[]>
  /** Nishonlangan olov darajalari (minDays) — har biri BIR marta */
  celebratedStreakTiers?: number[]
  /** Nishonlangan yo'ldosh bosqichlari (minWords) — har biri BIR marta */
  celebratedCompanionStages?: number[]
  /** Eng uzun kombo (seans ichida ketma-ket to'g'ri) — yashirin nishon uchun */
  bestCombo?: number
  /** Topilgan sehrli so'zlar — hafta kaliti ro'yxati */
  secretWordWeeks?: string[]
  /**
   * O'yinlardagi shaxsiy rekordlar.
   *
   * Ixtiyoriy: eski profillarda yo'q va shu holicha ishlaydi.
   */
  gameBests?: Partial<Record<GameId, number>>
  /**
   * Topshirilgan yig'ma imtihonlar: bo'lim id → natija.
   *
   * Imtihon "topshirilgan" — savollar tugagan VA xato so'zlar qayta
   * o'zlashtirilgan bo'lsa. Ixtiyoriy: eski profillarda yo'q.
   */
  examResults?: Record<string, ExamResult>
  /**
   * O'quv rejalari: `<til>:<kitob id>` → reja.
   *
   * Til prefiksi shart: kitob id si tilsiz va "Asosiy lug'at" uchala
   * tilda ham bor. Ixtiyoriy: eski profillarda yo'q.
   */
  studyPlans?: Record<string, StudyPlanRecord>
  /**
   * MOSLASHUV DVIGATELI (`core/adaptive`) — ilova foydalanuvchidan
   * o'rganadi. Hammasi ixtiyoriy: eski profillarda yo'q va sukut
   * qiymatlari bilan ishlaydi.
   */
  adaptive?: AdaptiveState
  /**
   * Noto'g'ri fe'llar: fe'l (1-shakl) → Leitner holati (`core/verbs`).
   * Ixtiyoriy: eski profillarda yo'q.
   */
  irregularVerbs?: Record<string, { box: number; due: number; lapses: number }>
  /**
   * Fe'llar murabbiyi nimani o'rgandi (`core/verbs/adaptive`): xato
   * turlari, mashq turlari aniqligi, adashtiriladigan juftlar, takror
   * oraliqlari. Ixtiyoriy.
   */
  verbStats?: VerbAdaptiveStats
}

/** Ilova foydalanuvchi haqida nimani o'rgangan */
export interface AdaptiveState {
  /** Oxirgi haqiqiy takrorlar natijasi (1 — esladi, 0 — unutdi) */
  recallLog?: number[]
  /** Oraliq ko'paytuvchisi (1 — standart SM-2) */
  intervalModifier?: number
  /** Ko'paytuvchi o'zgargan paytlar — "ilova nima qildi" hisoboti uchun */
  modifierHistory?: Array<{ at: number; value: number; retention: number }>
  /** Soat bo'yicha javoblar — eng yaxshi o'qish vaqti */
  hourStats?: Record<number, { answered: number; correct: number }>
}

/** Saqlanadigan o'quv rejasi (`core/books/plan.ts` dagi StudyPlan) */
export interface StudyPlanRecord {
  bookId: string
  /** Necha kunda tugatish maqsadi */
  days: number
  /** Reja boshlangan kun boshi */
  startedAt: number
  /** Reja boshlanganda shu kitobdan nechta so'z bilingan edi */
  learnedAtStart: number
}

/** Yig'ma imtihon natijasi */
export interface ExamResult {
  /** Qachon topshirildi */
  at: number
  /** Birinchi urinishda to'g'ri javoblar */
  correct: number
  /** Savollar soni */
  total: number
}

/** O'yin identifikatorlari */
export type GameId = 'speed' | 'memory' | 'truefalse'

/** Yangi foydalanuvchi profili */
export function createProfile(): ProfileRecord {
  return {
    id: 'me',
    totalXp: 0,
    // Bitta muzlatish sovg'a: birinchi xatoda streak yo'qolib, foydalanuvchi
    // ilovadan butunlay voz kechmasligi uchun
    freezesAvailable: 1,
    frozenDays: [],
    lastFreezeAwardedAtStreak: 0,
    unlockedBadges: [],
    badgeUnlockedAt: {},
    perfectSessions: 0,
  }
}
