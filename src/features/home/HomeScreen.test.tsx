import { describe, expect, it } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { addMissingCards, db, ensureProfile, recordAnswer, syncBadges, type NewCardRecordInput } from '@/core/db'
import { addDays, startOfDay } from '@/lib/date'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { HomeScreen } from './HomeScreen'

const WORDS: NewCardRecordInput[] = [
  { word: 'hello', translation: 'salom', language: 'en' },
  { word: 'water', translation: 'suv', language: 'en' },
]

function renderScreen(dailyGoalWords = 20) {
  useSettingsStore.getState().reset()
  useSettingsStore.getState().setLearningLanguage('en')
  useSettingsStore.getState().setDailyGoalWords(dailyGoalWords)

  return render(
    <MemoryRouter>
      <HomeScreen />
    </MemoryRouter>,
  )
}

/** `daysAgo` kun oldin, tushda */
const dayAgo = (daysAgo: number) => addDays(startOfDay(Date.now()), -daysAgo) + 43_200_000

describe('HomeScreen — geymifikatsiya', () => {
  it('boshlang‘ich holatda streak nol', async () => {
    renderScreen()

    await waitFor(() => {
      expect(screen.getByTestId('streak-badge')).toHaveTextContent('0')
    })
  })

  it('ketma-ket kunlardagi faoliyatdan streakni ko‘rsatadi', async () => {
    await recordAnswer({ cardId: 'a', verdict: 'correct', dailyGoalWords: 20, now: dayAgo(0) })
    await recordAnswer({ cardId: 'b', verdict: 'correct', dailyGoalWords: 20, now: dayAgo(1) })
    await recordAnswer({ cardId: 'c', verdict: 'correct', dailyGoalWords: 20, now: dayAgo(2) })

    renderScreen()

    await waitFor(() => {
      expect(screen.getByTestId('streak-badge')).toHaveTextContent('3')
    })
  })

  it('XP va darajani ko‘rsatadi', async () => {
    // 10 ta to'g'ri javob = 100 XP = 2-daraja
    for (let i = 0; i < 10; i += 1) {
      await recordAnswer({ cardId: `c${i}`, verdict: 'correct', dailyGoalWords: 20 })
    }

    renderScreen()

    await waitFor(() => {
      // 10 × 10 + birinchi g'alaba bonusi 10
      expect(screen.getByTestId('total-xp')).toHaveTextContent('110 XP')
    })
    expect(screen.getByText(/2-daraja/)).toBeInTheDocument()
  })

  it('kunlik maqsad progressini NOYOB so‘zlar bo‘yicha hisoblaydi', async () => {
    // Bitta so'zni uch marta takrorlash — progress baribir 1
    for (let i = 0; i < 3; i += 1) {
      await recordAnswer({ cardId: 'en:hello', verdict: 'correct', dailyGoalWords: 20 })
    }
    await recordAnswer({ cardId: 'en:water', verdict: 'correct', dailyGoalWords: 20 })

    renderScreen()

    await waitFor(() => {
      expect(screen.getByTestId('daily-goal')).toHaveTextContent('2 / 20')
    })
  })

  it('maqsad bajarilganda tabriklaydi', async () => {
    await recordAnswer({ cardId: 'a', verdict: 'correct', dailyGoalWords: 2 })
    await recordAnswer({ cardId: 'b', verdict: 'correct', dailyGoalWords: 2 })

    renderScreen(2)

    expect(await screen.findByText(/daily goal/i)).toBeInTheDocument()
  })

  it('takrorlanadigan kartalar sonini ko‘rsatadi', async () => {
    await addMissingCards(WORDS, Date.now() - 60_000)
    // Takrorlash navbatiga faqat KO'RILGAN kartalar tushadi
    const { db } = await import('@/core/db/db')
    await db.cards.toCollection().modify({ totalReviews: 1 })

    renderScreen()

    expect(await screen.findByText(/2 ta so.z unutish arafasida/i)).toBeInTheDocument()
  })

  it('YANGI so‘zlar takrorlash sifatida ko‘rsatilmaydi', async () => {
    // Hech qachon ko'rilmagan so'zni "unutish arafasida" deb ko'rsatish
    // yangi foydalanuvchini bekorga qo'rqitardi (4440 ta so'z)
    await addMissingCards(WORDS, Date.now() - 60_000)

    renderScreen()

    // Birinchi darsdan oldin takrorlash kartasi UMUMAN chiqmaydi — bo'sh
    // xabar va bo'sh ekranga olib boruvchi tugma o'lik yo'l edi (audit #2)
    await waitFor(() => {
      expect(screen.getByTestId('hero-cta')).toHaveTextContent('Darsni boshlash')
    })
    expect(screen.queryByText('Bugun takrorlash')).not.toBeInTheDocument()
    expect(screen.queryByText(/unutish arafasida/i)).not.toBeInTheDocument()
  })
})

describe('nishonlar', () => {
  it('shart bajarilganda nishon ochiladi', async () => {
    const result = await syncBadges({
      learnedWords: 10,
      matureWords: 0,
      currentStreak: 1,
      longestStreak: 1,
      totalAnswers: 10,
    })

    expect(result.newlyUnlocked).toContain('first-10-words')
    expect(result.newlyUnlocked).toContain('first-steps')
  })
})

describe('HomeScreen — o‘yinlar qulfi', () => {
  it('4 ta so‘z ko‘rilmaguncha o‘yinlar qulf va sabab yoziladi', async () => {
    await db.cards.clear()
    await addMissingCards([
      { word: 'a', translation: 'aa', language: 'en' },
      { word: 'b', translation: 'bb', language: 'en' },
    ])
    await db.cards.update('en:a', { totalReviews: 1 })
    useSettingsStore.getState().reset()
    useSettingsStore.getState().setLearningLanguage('en')

    render(
      <MemoryRouter>
        <HomeScreen />
      </MemoryRouter>,
    )

    expect(await screen.findByTestId('games-locked')).toHaveTextContent('1/4 so‘z')
    expect(screen.queryByRole('link', { name: /o‘yinlar/i })).not.toBeInTheDocument()
  })

  it('til almashtirilganda eski tilning so‘zlari bir lahza ham ko‘rinmaydi', async () => {
    await db.cards.clear()
    await addMissingCards([
      { word: 'a', translation: 'aa', language: 'en' },
      { word: 'b', translation: 'bb', language: 'en' },
      { word: 'c', translation: 'cc', language: 'en' },
      { word: 'd', translation: 'dd', language: 'en' },
      { word: 'e', translation: 'ee', language: 'en' },
    ])
    for (const id of ['en:a', 'en:b', 'en:c', 'en:d', 'en:e']) {
      await db.cards.update(id, { totalReviews: 1 })
    }
    useSettingsStore.getState().reset()
    useSettingsStore.getState().setLearningLanguage('en')

    render(
      <MemoryRouter>
        <HomeScreen />
      </MemoryRouter>,
    )
    // Inglizcha: 5 ta ko'rilgan → o'yinlar ochiq
    expect(await screen.findByRole('link', { name: /o‘yinlar/i })).toBeInTheDocument()

    // Rus tiliga o'tildi: rus so'zlari yo'q → qulf. Eski (inglizcha)
    // natija bilan "ochiq" holat bir lahza ham chizilmasligi kerak
    act(() => useSettingsStore.getState().setLearningLanguage('ru'))
    expect(screen.queryByRole('link', { name: /o‘yinlar/i })).not.toBeInTheDocument()
    expect(await screen.findByTestId('games-locked')).toBeInTheDocument()
  })

  it('kamida 2 ta qiyin so‘z bo‘lsa bosh ekranda mashq taklifi chiqadi', async () => {
    await db.cards.clear()
    await addMissingCards([
      { word: 'a', translation: 'aa', language: 'en' },
      { word: 'b', translation: 'bb', language: 'en' },
      { word: 'c', translation: 'cc', language: 'en' },
    ])
    await db.cards.update('en:a', { totalReviews: 4, lapses: 3, interval: 1 })
    await db.cards.update('en:b', { totalReviews: 4, lapses: 2, interval: 1 })
    useSettingsStore.getState().reset()
    useSettingsStore.getState().setLearningLanguage('en')

    render(
      <MemoryRouter>
        <HomeScreen />
      </MemoryRouter>,
    )

    const card = await screen.findByTestId('weak-card')
    expect(card).toHaveTextContent('2 ta qiyin so‘z')
    expect(card.closest('a')).toHaveAttribute('href', '/review/weak')
  })

  it('kecha muzlatish ishlatilgan bo‘lsa bosh ekranda aytiladi', async () => {
    await db.cards.clear()
    await ensureProfile()
    await db.profile.update('me', { frozenDays: [startOfDay(addDays(Date.now(), -1))], freezesAvailable: 0 })
    useSettingsStore.getState().reset()
    useSettingsStore.getState().setLearningLanguage('en')

    render(
      <MemoryRouter>
        <HomeScreen />
      </MemoryRouter>,
    )

    expect(await screen.findByTestId('freeze-used')).toHaveTextContent('Zaxira: 0')
  })
})

describe('HomeScreen — bugungi reja', () => {
  it('reja yo‘q bo‘lsa xaritaga taklif chiqadi', async () => {
    await db.cards.clear()
    await db.profile.clear()
    await addMissingCards([
      { word: 'a', translation: 'aa', language: 'en', topic: 'Kitob 1 · 1-dars', level: 'A1' },
      { word: 'b', translation: 'bb', language: 'en', topic: 'Kitob 1 · 1-dars', level: 'A1' },
    ])

    renderScreen()

    expect(await screen.findByTestId('plan-invite')).toHaveAttribute('href', '/books')
  })

  it('reja bor bo‘lsa bugungi vazifa ko‘rinadi', async () => {
    await db.cards.clear()
    await db.profile.clear()
    await addMissingCards([
      { word: 'a', translation: 'aa', language: 'en', topic: 'Kitob 1 · 1-dars', level: 'A1' },
      { word: 'b', translation: 'bb', language: 'en', topic: 'Kitob 1 · 1-dars', level: 'A1' },
    ])
    const { createProfile } = await import('@/core/db')
    const { startOfDay } = await import('@/lib/date')
    await db.profile.put({
      ...createProfile(),
      studyPlans: {
        'en:kitob-1': {
          bookId: 'kitob-1',
          days: 2,
          startedAt: startOfDay(Date.now()),
          learnedAtStart: 0,
        },
      },
    })

    renderScreen()

    const card = await screen.findByTestId('plan-card')
    expect(card).toHaveTextContent('Bugungi vazifa')
    // 2 so'z / 2 kun → kuniga 1
    expect(card).toHaveTextContent('1 ta yangi so‘z')
    expect(card).toHaveTextContent('1-kun / 2')
    // Tugma rejadagi kitobning darsini ochadi
    expect(await screen.findByTestId('plan-card-start')).toHaveTextContent('kamida 1 so‘z')
  })

  it('bugungi TAKROR rejadagi yangi so‘z sifatida sanalmaydi', async () => {
    await db.cards.clear()
    await db.profile.clear()
    await addMissingCards([
      { word: 'a', translation: 'aa', language: 'en', topic: 'Kitob 1 · 1-dars', level: 'A1' },
      { word: 'b', translation: 'bb', language: 'en', topic: 'Kitob 1 · 1-dars', level: 'A1' },
      { word: 'old', translation: 'eski', language: 'en', topic: 'Kitob 1 · 0-dars', level: 'A1' },
    ])
    const { createProfile, recordAnswer } = await import('@/core/db')
    const { startOfDay } = await import('@/lib/date')
    // Eski so'z kecha o'rganilgan, bugun takrorlandi
    await db.cards.update('en:old', { totalReviews: 3, firstSeenAt: startOfDay(Date.now()) - 86_400_000 })
    await recordAnswer({ cardId: 'en:old', verdict: 'correct', dailyGoalWords: 20 })
    await db.profile.put({
      ...createProfile(),
      studyPlans: {
        'en:kitob-1': { bookId: 'kitob-1', days: 2, startedAt: startOfDay(Date.now()), learnedAtStart: 1 },
      },
    })

    renderScreen()

    const card = await screen.findByTestId('plan-card')
    // Vazifa: 1 ta yangi so'z, bajarilgani 0 — takror hisobga kirmadi
    expect(card).toHaveTextContent('0/1')
    expect(card).not.toHaveTextContent('bajarildi')
  })

  it('takror navbati katta bo‘lsa reja avval takrorga yo‘naltiradi', async () => {
    await db.cards.clear()
    await db.profile.clear()
    await addMissingCards([
      ...Array.from({ length: 30 }, (_, i) => ({
        word: `w${i}`,
        translation: `t${i}`,
        language: 'en' as const,
        topic: 'Kitob 1 · 1-dars',
        level: 'A1' as const,
      })),
      { word: 'n', translation: 'nn', language: 'en', topic: 'Kitob 1 · 2-dars', level: 'A1' },
    ])
    await db.cards.where('id').startsWith('en:w').modify({ totalReviews: 2, repetitions: 1, dueDate: 0 })
    const { createProfile } = await import('@/core/db')
    const { startOfDay } = await import('@/lib/date')
    await db.profile.put({
      ...createProfile(),
      studyPlans: {
        'en:kitob-1': { bookId: 'kitob-1', days: 10, startedAt: startOfDay(Date.now()), learnedAtStart: 30 },
      },
    })

    renderScreen()

    expect(await screen.findByTestId('plan-card-load')).toHaveTextContent('30 ta so‘z')
    const start = screen.getByTestId('plan-card-start')
    expect(start).toHaveTextContent('Avval takror · 30 ta')
    expect(start).toHaveAttribute('href', '/review')
  })

  it('reja bo‘lsa qahramon tugmasi ham REJADAGI kitobning darsiga olib boradi', async () => {
    await db.cards.clear()
    await db.profile.clear()
    await addMissingCards([
      { word: 'hello', translation: 'salom', language: 'en', topic: 'Salomlashish', level: 'A1' },
      { word: 'a', translation: 'aa', language: 'en', topic: 'Kitob 1 · 1-dars', level: 'A1' },
    ])
    const { saveTopicOrder } = await import('@/content/topicOrderCache')
    saveTopicOrder('en', ['Salomlashish', 'Kitob 1 · 1-dars'])
    const { createProfile } = await import('@/core/db')
    await db.profile.put({
      ...createProfile(),
      studyPlans: {
        'en:kitob-1': { bookId: 'kitob-1', days: 10, startedAt: 0, learnedAtStart: 0 },
      },
    })

    renderScreen()

    // Umumiy joriy bo'lim "Salomlashish" — lekin reja Kitob 1 uchun
    await waitFor(() => {
      expect(screen.getByTestId('hero-cta')).toHaveAttribute('href', '/lesson/a1-kitob-1-1-dars')
    })
  })
})
