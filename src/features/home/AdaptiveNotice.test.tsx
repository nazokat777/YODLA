import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { createProfile, db } from '@/core/db'
import { AdaptiveNotice } from './AdaptiveNotice'

function renderNotice() {
  return render(
    <MemoryRouter>
      <AdaptiveNotice />
    </MemoryRouter>,
  )
}

describe('AdaptiveNotice — ilova sizga moslashdi', () => {
  beforeEach(async () => {
    localStorage.clear()
    await db.profile.clear()
  })

  it('yangi sozlash bo‘lsa bir marta aytiladi, yopilgach qaytmaydi', async () => {
    await db.profile.put({
      ...createProfile(),
      adaptive: { modifierHistory: [{ at: 1000, value: 1.12, retention: 0.97 }] },
    })
    const { unmount } = renderNotice()

    const notice = await screen.findByTestId('adaptive-notice')
    expect(notice).toHaveTextContent('97%')
    expect(notice).toHaveTextContent('kechroq qaytadi')

    fireEvent.click(screen.getByRole('button', { name: 'Yopish' }))
    expect(screen.queryByTestId('adaptive-notice')).not.toBeInTheDocument()
    unmount()

    renderNotice()
    await waitFor(() => expect(screen.queryByTestId('adaptive-notice')).not.toBeInTheDocument())
  })

  it('oldingidan kamaygan bo‘lsa — "ertaroq qaytadi"', async () => {
    await db.profile.put({
      ...createProfile(),
      adaptive: {
        modifierHistory: [
          { at: 1000, value: 1.3, retention: 0.98 },
          { at: 2000, value: 1.2, retention: 0.82 },
        ],
      },
    })
    renderNotice()

    expect(await screen.findByTestId('adaptive-notice')).toHaveTextContent('ertaroq qaytadi')
  })
})
