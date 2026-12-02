import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { CardRecord } from '@/core/db'
import { WordIntro } from './WordIntro'
import { rememberRevealedWord } from '@/lib/wordOfDayMemo'

const CARD: CardRecord = {
  id: 'en:hello',
  word: 'hello',
  translation: 'salom',
  language: 'en',
  level: 'A1',
  topic: 'Salomlashish',
  interval: 0,
  repetitions: 0,
  easeFactor: 2.5,
  dueDate: 0,
  createdAt: 0,
  lastReviewedAt: null,
  totalReviews: 0,
  lapses: 0,
}

describe('WordIntro', () => {
  it('so‘zni VA tarjimasini birga ko‘rsatadi', () => {
    render(<WordIntro card={CARD} onContinue={() => {}} />)

    expect(screen.getByText('hello')).toBeInTheDocument()
    expect(screen.getByText('salom')).toBeInTheDocument()
  })

  it('“yangi so‘z” ekani aytiladi', () => {
    render(<WordIntro card={CARD} onContinue={() => {}} />)

    expect(screen.getByText(/yangi so‘z|yangi so'z/i)).toBeInTheDocument()
  })

  it('davom etish tugmasi bosilganda onContinue chaqiriladi', () => {
    const onContinue = vi.fn()
    render(<WordIntro card={CARD} onContinue={onContinue} />)

    fireEvent.click(screen.getByRole('button', { name: /tushundim/i }))

    expect(onContinue).toHaveBeenCalledTimes(1)
  })

  it('arabcha namuna jumlaning O‘QILISHI ko‘rsatiladi, inglizchada esa yo‘q', () => {
    render(
      <WordIntro
        card={{
          ...CARD,
          id: 'ar:kitob',
          word: 'كِتَاب',
          language: 'ar',
          sentence: 'أَقْرَأُ الْكِتَابَ',
          sentenceTranslation: "Men kitob o'qiyman",
        }}
        onContinue={vi.fn()}
      />,
    )
    expect(screen.getByTestId('intro-sentence-reading')).toHaveAttribute('dir', 'ltr')
    expect(screen.getByTestId('intro-sentence-reading').textContent?.length).toBeGreaterThan(3)
  })

  it('HARAKATSIZ arabcha jumlaga o‘qilish ko‘rsatilmaydi — "dftr" kabi shovqin chalg‘itadi', () => {
    render(
      <WordIntro
        card={{
          ...CARD,
          id: 'ar:kitob',
          word: 'كِتَاب',
          language: 'ar',
          sentence: 'أقرأ الكتاب',
          sentenceTranslation: "Men kitob o'qiyman",
        }}
        onContinue={vi.fn()}
      />,
    )
    expect(screen.queryByTestId('intro-sentence-reading')).not.toBeInTheDocument()
  })

  it('lotin yozuvida jumla o‘qilishi CHIZILMAYDI', () => {
    render(
      <WordIntro card={{ ...CARD, sentence: 'Hello, my friend' }} onContinue={vi.fn()} />,
    )
    expect(screen.queryByTestId('intro-sentence-reading')).not.toBeInTheDocument()
  })

  it('bugun ochilgan kunning so‘zi darsda "buni bilasan" belgisi bilan', () => {
    rememberRevealedWord(CARD.id)
    render(<WordIntro card={CARD} onContinue={vi.fn()} />)

    expect(screen.getByText(/buni bilasan/i)).toBeInTheDocument()
  })

  it('so‘z o‘rganilayotgan til yo‘nalishida chiziladi', () => {
    render(<WordIntro card={{ ...CARD, language: 'ar', word: 'سَلَام' }} onContinue={() => {}} />)

    expect(screen.getByText('سَلَام').closest('[dir]')).toHaveAttribute('dir', 'rtl')
  })
})

it('tarjima ekran o‘quvchi uchun BELGILANADI', () => {
  /*
   * Chiziq faqat ko'z uchun: ekran o'quvchi kartani "вода, voda, suv"
   * deb o'qiydi va oxirgisi tarjima ekani hech nimadan bilinmaydi.
   */
  render(<WordIntro card={CARD} onContinue={() => {}} />)

  expect(screen.getByText(/ma.nosi:/i)).toBeInTheDocument()
})

describe('WordIntro — ovoz yo‘q bo‘lsa', () => {
  it('🔇 tugma va bosilganda tushuntirish chiqadi (audit #2 №5)', async () => {
    const { render, screen, fireEvent } = await import('@testing-library/react')
    const { WordIntro } = await import('./WordIntro')
    // jsdom'da nutq sintezi yo'q — aynan "ovoz o'rnatilmagan" holat
    render(
      <WordIntro
        card={{
          id: 'en:x', word: 'x', translation: 'y', language: 'en', interval: 0, repetitions: 0,
          easeFactor: 2.5, dueDate: 0, createdAt: 0, lastReviewedAt: null, totalReviews: 0, lapses: 0,
        }}
        onContinue={() => {}}
      />,
    )

    const muted = await screen.findByTestId('speak-unavailable')
    fireEvent.click(muted)
    expect(screen.getByRole('status')).toHaveTextContent(/ovoz o‘rnatilmagan/i)
  })
})

describe('WordIntro — qiyin so‘zni qayta tanishtirish', () => {
  it('nishon qiyinlikni aytadi va bolaning o‘z ilgagini ko‘rsatadi', async () => {
    const { render, screen } = await import('@testing-library/react')
    const { WordIntro } = await import('./WordIntro')
    render(
      <WordIntro
        card={{ ...CARD, lapses: 5, totalReviews: 9, mnemonic: 'pilov — yostiqdan pilov chiqdi' }}
        relearn
        onContinue={vi.fn()}
      />,
    )
    expect(screen.getByText(/qaytadan tanishamiz — 5 marta/i)).toBeInTheDocument()
    expect(screen.getByTestId('relearn-mnemonic')).toHaveTextContent('yostiqdan pilov')
  })
})
