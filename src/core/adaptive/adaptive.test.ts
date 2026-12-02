import { describe, expect, it } from 'vitest'
import {
  appendRecall,
  applyModifier,
  measuredRetention,
  MIN_RECALL_SAMPLES,
  MODIFIER_MAX,
  MODIFIER_MIN,
  RECALL_LOG_SIZE,
  tuneModifier,
} from './retention'
import { addHourAnswer, bestStudyHour, MIN_HOUR_ANSWERS, suggestDailyGoal } from './insights'

/** `passed` tadan to'g'ri, qolgani xato — jami `total` */
function log(total: number, passed: number): number[] {
  return Array.from({ length: total }, (_, index) => (index < passed ? 1 : 0))
}

describe('retention — oraliqlarni o‘zi sozlash', () => {
  it('jurnal eng ko‘p RECALL_LOG_SIZE ta, eskisi tushadi', () => {
    let current: number[] = []
    for (let i = 0; i < RECALL_LOG_SIZE + 10; i += 1) current = appendRecall(current, i % 2 === 0)
    expect(current).toHaveLength(RECALL_LOG_SIZE)
  })

  it('eslash darajasi', () => {
    expect(measuredRetention([])).toBeNull()
    expect(measuredRetention([1, 1, 0, 1])).toBe(0.75)
  })

  it('sinov kam bo‘lsa — o‘zgarmaydi', () => {
    expect(tuneModifier(log(MIN_RECALL_SAMPLES - 1, 0), 1)).toBe(1)
  })

  it('maqsadga yaqin (86–94%) — o‘zgarmaydi', () => {
    expect(tuneModifier(log(100, 90), 1)).toBe(1)
  })

  it('juda yaxshi eslasa (98%) — oraliqlar CHO‘ZILADI', () => {
    const next = tuneModifier(log(100, 98), 1)
    expect(next).toBeGreaterThan(1)
    expect(next).toBeLessThanOrEqual(MODIFIER_MAX)
  })

  it('ko‘p unutsa (75%) — oraliqlar QISQARADI', () => {
    const next = tuneModifier(log(100, 75), 1)
    expect(next).toBeLessThan(1)
    expect(next).toBeGreaterThanOrEqual(MODIFIER_MIN)
  })

  it('bir qadamda sakramaydi — idealga asta yaqinlashadi', () => {
    const once = tuneModifier(log(100, 60), 1)
    expect(once).toBeGreaterThan(MODIFIER_MIN)
    // Bir necha marta takrorlansa — chegaraga yetadi, lekin undan o'tmaydi
    let value = 1
    for (let i = 0; i < 30; i += 1) value = tuneModifier(log(100, 60), value)
    expect(value).toBeLessThanOrEqual(MODIFIER_MIN + 0.02)
    expect(value).toBeGreaterThanOrEqual(MODIFIER_MIN)
  })

  it('faqat bitirilgan so‘zga qo‘llanadi (3-takrordan)', () => {
    expect(applyModifier(6, 1, 1.4)).toBe(6)
    expect(applyModifier(10, 2, 1.4)).toBe(14)
    expect(applyModifier(10, 3, 0.6)).toBe(6)
    expect(applyModifier(1, 5, 0.6)).toBe(1)
  })
})

describe('insights — eng yaxshi vaqt va maqsad', () => {
  it('eng aniq soat, kam javobli soat hisobga olinmaydi', () => {
    let stats = addHourAnswer(undefined, 8, true)
    // 8:00 — 1 ta javob 100% (hisobga olinmaydi)
    for (let i = 0; i < MIN_HOUR_ANSWERS; i += 1) stats = addHourAnswer(stats, 19, i < 18)
    for (let i = 0; i < MIN_HOUR_ANSWERS; i += 1) stats = addHourAnswer(stats, 7, i < 12)

    expect(bestStudyHour(stats)).toMatchObject({ hour: 19, accuracy: 0.9 })
    expect(bestStudyHour(undefined)).toBeNull()
  })

  it('maqsad doim oshib bajarilsa — oshirishni taklif qiladi', () => {
    expect(suggestDailyGoal([20, 18, 25, 30, 22, 19, 24], 10)).toMatchObject({
      direction: 'up',
      goal: 15,
    })
  })

  it('maqsad deyarli bajarilmasa — kamaytirishni taklif qiladi', () => {
    expect(suggestDailyGoal([4, 6, 3, 5, 8, 2, 4], 20)).toMatchObject({
      direction: 'down',
      goal: 15,
    })
  })

  it('o‘rtacha holatda yoki faol kun kam bo‘lsa — taklif yo‘q', () => {
    expect(suggestDailyGoal([10, 12, 8, 11, 9, 10, 13], 10)).toBeNull()
    expect(suggestDailyGoal([0, 0, 0, 30, 0, 30, 0], 10)).toBeNull()
    expect(suggestDailyGoal([30, 30], 10)).toBeNull()
  })
})

describe('isLeech — qiyin so‘z', () => {
  it('ko‘p unutilgan va hali mustahkam emas', async () => {
    const { isLeech, LEECH_LAPSES } = await import('./retention')
    expect(isLeech({ lapses: LEECH_LAPSES, interval: 1 })).toBe(true)
    expect(isLeech({ lapses: LEECH_LAPSES - 1, interval: 1 })).toBe(false)
    // Endi uzoq xotirada — tarixi qanday bo'lmasin, qiyin emas
    expect(isLeech({ lapses: 9, interval: 30 })).toBe(false)
  })
})

describe('newWordsBudget — yuklama nazorati', () => {
  it('takror qarzi oshgani sari yangi so‘zlar kamayadi, lekin nolga tushmaydi', async () => {
    const { newWordsBudget } = await import('./insights')
    expect(newWordsBudget(0, 4)).toBe(4)
    expect(newWordsBudget(20, 4)).toBe(4)
    expect(newWordsBudget(35, 4)).toBe(3)
    expect(newWordsBudget(60, 4)).toBe(2)
    expect(newWordsBudget(500, 4)).toBe(1)
    expect(newWordsBudget(500, 1)).toBe(1)
  })
})

describe('flowOffset — seans ichida qiyinlik', () => {
  it('ketma-ket to‘g‘ri — qiyinlashadi, ketma-ket xato — osonlashadi', async () => {
    const { flowOffset } = await import('./insights')
    expect(flowOffset([])).toBe(0)
    expect(flowOffset([true, true, true, true])).toBe(0)
    expect(flowOffset([true, true, true, true, true])).toBe(1)
    expect(flowOffset(Array.from({ length: 8 }, () => true))).toBe(2)
    expect(flowOffset([true, true, false, true, false])).toBe(-1)
    expect(flowOffset([false, false])).toBe(-1)
    // Bitta xato — hali tushirmaydi
    expect(flowOffset([true, true, true, false])).toBe(0)
  })
})
