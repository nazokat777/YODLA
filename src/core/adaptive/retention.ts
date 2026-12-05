/**
 * O'ZINI O'ZI SOZLAYDIGAN TAKROR — eslab qolish darajasiga qarab.
 *
 * MUAMMO: SM-2 hammaga bir xil oraliq beradi ("3 kun → 7 kun → ..."),
 * lekin odamlar har xil. Bir bola uchun 7 kun juda uzoq (unutadi),
 * boshqasi uchun juda yaqin (bilgan so'zni bekorga takrorlaydi).
 *
 * YECHIM — haqiqiy natijani o'lchab, oraliqlarni o'zi to'g'rilash.
 * Har HAQIQIY takrorda (so'z o'rganilgan, muddati kelgan — ya'ni xotira
 * sinovi) natija yoziladi. Agar bola 95% eslasa — oraliqlar keraksiz
 * qisqa, cho'ziladi; 80% eslasa — juda uzoq, qisqartiriladi. Maqsad
 * ~90%: tadqiqotlarda bu "qiyin, lekin yengib bo'ladigan" daraja —
 * eslash urinishi xotirani eng ko'p mustahkamlaydigan nuqta.
 *
 * Formula (Anki "interval modifier" bilan bir xil asos):
 *   ideal = ln(maqsad) / ln(haqiqiy)
 * Unutish egri chizig'i eksponensial: oraliqni k barobar o'zgartirish
 * eslashni r → r^k ga o'zgartiradi. Shuning uchun r^k = maqsad dan
 * k = ln(maqsad)/ln(r).
 *
 * Ehtiyotkorlik: kamida 40 ta sinov kerak (tasodifiy shovqin bo'yicha
 * sozlanmasin), har safar idealga 30% gina yaqinlashadi (sakramasin),
 * va [0.6, 1.5] chegarasidan chiqmaydi.
 */

/** Maqsadli eslash darajasi */
export const TARGET_RETENTION = 0.9

/** Sozlash uchun eng kam sinovlar */
export const MIN_RECALL_SAMPLES = 40

/** Saqlanadigan oxirgi sinovlar (eskisi tushib ketadi) */
export const RECALL_LOG_SIZE = 200

/** Shu oraliqda bo'lsa — o'zgartirilmaydi (shovqinga javob bermaslik) */
const DEAD_ZONE = { low: 0.86, high: 0.94 } as const

/** Bir qadamda idealga qanchalik yaqinlashadi */
const STEP = 0.3

export const MODIFIER_MIN = 0.6
export const MODIFIER_MAX = 1.5

/** Sinovlar jurnaliga yangi natija qo'shadi (oxirgi `RECALL_LOG_SIZE` ta) */
export function appendRecall(log: readonly number[], passed: boolean): number[] {
  const next = [...log, passed ? 1 : 0]
  return next.length > RECALL_LOG_SIZE ? next.slice(next.length - RECALL_LOG_SIZE) : next
}

/** Haqiqiy eslash darajasi (sinov yo'q bo'lsa `null`) */
export function measuredRetention(log: readonly number[]): number | null {
  if (log.length === 0) return null
  return log.reduce((sum, value) => sum + value, 0) / log.length
}

/**
 * Yangi oraliq ko'paytuvchisi.
 *
 * Qaytaradi: hozirgi qiymat (o'zgarmasa) yoki yangisi. Sinov yetarli
 * bo'lmasa yoki natija maqsadga yaqin bo'lsa — o'zgarmaydi.
 */
export function tuneModifier(
  log: readonly number[],
  current: number,
  minSamples: number = MIN_RECALL_SAMPLES,
): number {
  if (log.length < minSamples) return current

  const retention = measuredRetention(log)!
  if (retention >= DEAD_ZONE.low && retention <= DEAD_ZONE.high) return current

  // 100% va 0% da logarifm cheksiz — chetidan biroz ichkariga
  const safe = Math.min(0.99, Math.max(0.5, retention))
  const ideal = Math.log(TARGET_RETENTION) / Math.log(safe)
  const target = Math.min(MODIFIER_MAX, Math.max(MODIFIER_MIN, current * ideal))
  const next = current + (target - current) * STEP

  return Math.round(Math.min(MODIFIER_MAX, Math.max(MODIFIER_MIN, next)) * 100) / 100
}

/**
 * Oraliqqa ko'paytuvchini qo'llaydi.
 *
 * Faqat "bitirilgan" so'zlarga (3-takrordan boshlab): birinchi ikki
 * oraliq (1 kun, 6 kun) — o'rganish bosqichi, ularni cho'zish yangi
 * so'zni unuttirib yuborardi.
 */
export function applyModifier(interval: number, repetitionsBefore: number, modifier: number): number {
  if (repetitionsBefore < 2 || modifier === 1) return interval
  return Math.max(1, Math.round(interval * modifier))
}

/**
 * "QIYIN SO'Z" (leech) chegarasi — shuncha marta unutilgan so'z.
 *
 * Bunday so'zni yana va yana so'rash ishlamaydi: bola har safar bir xil
 * xatoni takrorlaydi va so'z "qo'rqinchli"ga aylanadi. Moslashuv:
 * seansda u birinchi uchraganda SAVOL emas, qayta TANISHTIRUV
 * beriladi — boshqa xotira usuli bilan (Anki ham bunday so'zlarni
 * alohida "leech" deb belgilaydi).
 */
export const LEECH_LAPSES = 4

/** So'z hozir ham "qiyin so'z"mi — uzoq xotiraga o'tgan bo'lsa emas */
export function isLeech(card: { lapses: number; interval: number }): boolean {
  return card.lapses >= LEECH_LAPSES && card.interval < 21
}
