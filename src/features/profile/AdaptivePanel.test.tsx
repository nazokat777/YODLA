import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { createProfile, db } from '@/core/db'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { AdaptivePanel } from './AdaptivePanel'

describe('AdaptivePanel — ilova sizga moslashmoqda', () => {
  beforeEach(async () => {
    await db.profile.clear()
    await db.dailyStats.clear()
    useSettingsStore.getState().reset()
  })

  it('sinov kam bo‘lsa "o‘lchanmoqda" deydi', async () => {
    await db.profile.put({ ...createProfile(), adaptive: { recallLog: [1, 1, 0] } })
    render(<AdaptivePanel />)

    expect(await screen.findByTestId('adaptive-retention')).toHaveTextContent('3/40')
  })

  it('oraliqlar uzaytirilganini dalil bilan aytadi', async () => {
    await db.profile.put({
      ...createProfile(),
      adaptive: { recallLog: Array.from({ length: 50 }, () => 1), intervalModifier: 1.2 },
    })
    render(<AdaptivePanel />)

    const retention = await screen.findByTestId('adaptive-retention')
    expect(retention).toHaveTextContent('100%')
    expect(retention).toHaveTextContent('20% uzaytirildi')
  })

  it('eng yaxshi soatni topadi va eslatmani shu soatga qo‘yadi', async () => {
    await db.profile.put({
      ...createProfile(),
      adaptive: { hourStats: { 7: { answered: 30, correct: 27 }, 21: { answered: 30, correct: 15 } } },
    })
    useSettingsStore.getState().setReminderHour(19)
    render(<AdaptivePanel />)

    expect(await screen.findByTestId('adaptive-hour')).toHaveTextContent('07:00')
    fireEvent.click(screen.getByTestId('adaptive-hour-apply'))
    expect(useSettingsStore.getState().reminderHour).toBe(7)
  })
})

describe('AdaptivePanel — yuklama nazorati', () => {
  it('takror navbati katta bo‘lsa sabab va yangi sur’at aytiladi', async () => {
    const { addMissingCards } = await import('@/core/db')
    await db.cards.clear()
    await db.profile.put(createProfile())
    await addMissingCards(
      Array.from({ length: 45 }, (_, i) => ({ word: `w${i}`, translation: `t${i}`, language: 'en' as const })),
    )
    await db.cards.toCollection().modify({ totalReviews: 2, repetitions: 1, dueDate: 0 })
    useSettingsStore.getState().reset()
    useSettingsStore.getState().setLearningLanguage('en')

    render(<AdaptivePanel />)

    const load = await screen.findByTestId('adaptive-load')
    expect(load).toHaveTextContent('45 ta so‘z')
    expect(load).toHaveTextContent('2 ta yangi so‘z')
  })
})
