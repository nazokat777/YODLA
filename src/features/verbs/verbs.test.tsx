import { beforeEach, describe, expect, it } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ALL_IRREGULAR_VERBS, VERB_FAMILIES } from '@/content/irregularVerbs'
import { createProfile, db } from '@/core/db'
import { clozeOf, regularized } from '@/core/verbs'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { VerbsScreen } from './VerbsScreen'
import { VerbLessonScreen } from './VerbLessonScreen'

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/verbs" element={<VerbsScreen />} />
        <Route path="/verbs/:familyId" element={<VerbLessonScreen />} />
      </Routes>
    </MemoryRouter>,
  )
}

/** Ekrandagi mashqqa javob beradi: to'g'ri yoki ataylab xato */
function answerCurrent(wrong: boolean) {
  const node = screen.getByTestId('verb-exercise')
  const verb = ALL_IRREGULAR_VERBS.find((item) => item.base === node.dataset.verb)!
  const kind = node.dataset.kind
  const ask = node.dataset.ask

  if (kind === 'triplet') {
    const order = [verb.base, wrong ? regularized(verb.base) : verb.past, verb.participle]
    for (const tile of order) {
      const button = screen
        .getAllByRole('button', { name: `${tile} — qo‘shish` })
        .find((candidate) => !candidate.hasAttribute('disabled'))!
      fireEvent.click(button)
    }
    fireEvent.click(screen.getByRole('button', { name: 'Tekshirish' }))
    return
  }

  if (kind === 'type') {
    const form = ask === 'participle' ? verb.participle : verb.past.split('/')[0]!
    fireEvent.change(screen.getByRole('textbox'), { target: { value: wrong ? regularized(verb.base) : form } })
    fireEvent.click(screen.getByRole('button', { name: 'Tekshirish' }))
    return
  }

  const correct =
    kind === 'meaning'
      ? verb.uz
      : kind === 'cloze'
        ? clozeOf(verb)!.correct
        : ask === 'participle'
          ? verb.participle
          : verb.past
  // Variant tugmasining matni — ichidagi birinchi <span> (belgisiz, aniq)
  const options = [...node.querySelectorAll<HTMLButtonElement>('button')].filter(
    (button) => button.querySelector('span') && button.getAttribute('aria-label') === null,
  )
  const textOf = (button: HTMLButtonElement) =>
    [...button.querySelectorAll('span')].map((span) => span.textContent?.trim()).find(Boolean) ?? ''
  const target = options.find((button) => (wrong ? textOf(button) !== correct : textOf(button) === correct))!
  fireEvent.click(target)
}

describe('VerbsScreen — oilalar yo‘li', () => {
  beforeEach(async () => {
    await db.profile.clear()
    useSettingsStore.getState().reset()
  })

  it('birinchi oila ochiq, keyingilari qulf; xulosa raqamlari', async () => {
    renderAt('/verbs')

    expect(await screen.findByTestId('verbs-summary')).toHaveTextContent('0/76 o‘rganildi')
    expect(screen.getByTestId('family-same')).toHaveAttribute('data-state', 'current')
    expect(screen.getByTestId('family-ought')).toHaveAttribute('data-state', 'locked')
    expect(screen.queryByTestId('verbs-review')).not.toBeInTheDocument()
  })

  it('oila o‘tilgach keyingisi ochiladi, takror vaqti kelsa tugma chiqadi', async () => {
    const same = Object.fromEntries(
      VERB_FAMILIES[0]!.verbs.map((verb) => [verb.base, { box: 1, due: 0, lapses: 0 }]),
    )
    await db.profile.put({ ...createProfile(), irregularVerbs: same })
    renderAt('/verbs')

    expect(await screen.findByTestId('family-ought')).toHaveAttribute('data-state', 'current')
    expect(screen.getByTestId('verbs-review')).toHaveTextContent('Takrorlash · 9 ta')
  })
})

describe('VerbLessonScreen — oila darsi', () => {
  beforeEach(async () => {
    await db.profile.clear()
    await db.dailyStats.clear()
    useSettingsStore.getState().reset()
  })

  it('tanishuv: qoida, naqsh, har fe‘lning uchala shakli, ma‘nosi va ilgagi', async () => {
    renderAt('/verbs/ought')

    const intro = await screen.findByTestId('verb-intro')
    expect(intro).toHaveTextContent('A – B – B')
    expect(intro).toHaveTextContent('[o:t]')
    expect(screen.getByTestId('intro-buy')).toHaveTextContent('buy→bought→bought')
    expect(screen.getByTestId('intro-buy')).toHaveTextContent('sotib olmoq')
    expect(screen.getByTestId('intro-buy')).toHaveTextContent('robot-bot')
  })

  it('xato fe‘l qayta keladi; natijada yaxshi/qiyin ro‘yxati va progress saqlanadi', async () => {
    renderAt('/verbs/boomerang')
    fireEvent.click(await screen.findByTestId('verb-start'))

    let wrongBase: string | null = null
    for (let step = 0; step < 40 && !screen.queryByTestId('verb-results'); step += 1) {
      const next = screen.queryByTestId('verb-next')
      if (next) {
        fireEvent.click(next)
        continue
      }
      if (screen.queryByTestId('verb-feedback')) {
        // To'g'ri javobdan keyin o'zi o'tadi
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 1200))
        })
        continue
      }
      const current = (await screen.findByTestId('verb-exercise')).dataset.verb!
      const makeWrong = wrongBase === null
      if (makeWrong) wrongBase = current
      answerCurrent(makeWrong)
      await screen.findByTestId('verb-feedback')
    }

    await screen.findByTestId('verb-results')
    expect(screen.getByTestId('verbs-hard')).toHaveTextContent('Qiynaldingiz — 1 ta')
    expect(screen.getByTestId('verbs-hard')).toHaveTextContent(wrongBase!)
    expect(screen.getByTestId('verbs-good')).toHaveTextContent('Yaxshi yodladingiz — 2 ta')

    await waitFor(async () => {
      const saved = (await db.profile.get('me'))?.irregularVerbs ?? {}
      expect(Object.keys(saved).sort()).toEqual(['become', 'come', 'run'])
    })
    // XP asosiy tizimga yozildi
    expect((await db.profile.get('me'))?.totalXp ?? 0).toBeGreaterThan(0)
  }, 60_000)
})

describe('Fe‘llar murabbiyi — o‘zini o‘zi rivojlantirish', () => {
  beforeEach(async () => {
    await db.profile.clear()
    await db.dailyStats.clear()
    useSettingsStore.getState().reset()
  })

  it('darsdagi xato TURI bilan yoziladi (tashxis)', async () => {
    renderAt('/verbs/boomerang')
    fireEvent.click(await screen.findByTestId('verb-start'))

    await screen.findByTestId('verb-exercise')
    answerCurrent(true)
    await screen.findByTestId('verb-feedback')

    await waitFor(async () => {
      const stats = (await db.profile.get('me'))?.verbStats
      const errors = Object.values(stats?.errors ?? {}).reduce((sum, count) => sum + (count ?? 0), 0)
      expect(errors).toBe(1)
    })
  })

  it('xarita: odatiy xato, qiyin mashq, adashtiradigan juftlar — dalil bilan', async () => {
    await db.profile.put({
      ...createProfile(),
      verbStats: {
        errors: { overregularize: 5, 'form-swap': 1 },
        kinds: { type: { answered: 10, correct: 6 }, form: { answered: 20, correct: 19 } },
        confusions: { 'buy>bring': 3 },
      },
    })
    renderAt('/verbs')

    expect(await screen.findByTestId('coach-habit')).toHaveTextContent('«-ed» qo‘shish')
    expect(screen.getByTestId('coach-habit')).toHaveTextContent('5 marta')
    expect(screen.getByTestId('coach-kind')).toHaveTextContent('Yozish')
    expect(screen.getByTestId('coach-kind')).toHaveTextContent('60%')
    expect(screen.getByTestId('coach-pairs')).toHaveTextContent('buy → bought → bought')
    expect(screen.getByTestId('coach-pairs')).toHaveTextContent('bring → brought → brought')
  })

  it('tanishuvda odatiy xato haqida ogohlantiradi, mashqda moslashuv izohi', async () => {
    await db.profile.put({
      ...createProfile(),
      verbStats: {
        errors: { overregularize: 4 },
        kinds: { triplet: { answered: 8, correct: 4 } },
        confusions: { 'buy>bring': 2 },
      },
    })
    renderAt('/verbs/ought')

    expect(await screen.findByTestId('verb-habit')).toHaveTextContent('-ed')
    fireEvent.click(screen.getByTestId('verb-start'))

    const banner = await screen.findByTestId('verb-adapted')
    expect(banner).toHaveTextContent('«Uch shakl» mashqi ko‘proq')
    expect(banner).toHaveTextContent('1 ta savolda adashtiradigan fe‘llaringiz yonma-yon')
  })

  it('takror: natijadagi ro‘yxat saqlashdan keyin ham bo‘sh qolmaydi', async () => {
    await db.profile.put({
      ...createProfile(),
      irregularVerbs: { come: { box: 2, due: 0, lapses: 0 } },
    })
    renderAt('/verbs/review')

    for (let step = 0; step < 30 && !screen.queryByTestId('verb-results'); step += 1) {
      if (screen.queryByTestId('verb-next')) {
        fireEvent.click(screen.getByTestId('verb-next'))
        continue
      }
      if (screen.queryByTestId('verb-feedback')) {
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 1200))
        })
        continue
      }
      await screen.findByTestId('verb-exercise')
      answerCurrent(false)
      await screen.findByTestId('verb-feedback')
    }

    await screen.findByTestId('verb-results')
    expect(screen.getByTestId('verbs-good')).toHaveTextContent('come → came → come')

    // Haqiqiy xotira sinovi o'lchandi
    await waitFor(async () => {
      expect((await db.profile.get('me'))?.verbStats?.recallLog).toEqual([1])
    })
  }, 60_000)
})
