import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const getAnswerOverlap = vi.fn()

vi.mock('@/features/analytics/api', () => ({
  getAnswerOverlap: (...args: unknown[]) => getAnswerOverlap(...args),
}))

import { AnswerOverlapPanel } from './AnswerOverlapPanel'

const payload = {
  success: true,
  message: 'ok',
  data: {
    examId: 'exam-1',
    totalSubmissions: 12,
    pairs: [],
  },
}

describe('AnswerOverlapPanel', () => {
  beforeEach(() => {
    getAnswerOverlap.mockReset()
  })

  it('hiện badge X-Cache và làm mới được hai lần MISS → HIT', async () => {
    getAnswerOverlap
      .mockResolvedValueOnce({ payload, cache: 'MISS' })
      .mockResolvedValueOnce({ payload, cache: 'HIT' })

    render(<AnswerOverlapPanel exams={[{ id: 'exam-1', title: 'Đề 1' }]} />)

    expect(await screen.findByTestId('answer-overlap-cache-badge')).toHaveTextContent('X-Cache: MISS')
    expect(screen.getByText('12 bài nộp · 0 cặp trùng đáp án đáng ngờ')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('answer-overlap-refresh'))
    await waitFor(() => {
      expect(screen.getByTestId('answer-overlap-cache-badge')).toHaveTextContent('X-Cache: HIT')
    })
    expect(getAnswerOverlap).toHaveBeenCalledTimes(2)
  })
})
