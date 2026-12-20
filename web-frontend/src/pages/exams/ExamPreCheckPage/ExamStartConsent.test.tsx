import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { CONSENT_TEXT, ExamStartConsent } from './ExamStartConsent'

describe('ExamStartConsent', () => {
  it('khóa nút bắt đầu cho tới khi thí sinh tick đồng ý', () => {
    const onStart = vi.fn()
    const Wrapper = () => {
      const [checked, setChecked] = useState(false)
      return <ExamStartConsent checked={checked} onCheckedChange={setChecked} onStart={onStart} />
    }
    render(<Wrapper />)

    expect(screen.getByText(CONSENT_TEXT)).toBeInTheDocument()
    const startButton = screen.getByRole('button', { name: /Bắt đầu làm bài/i })
    expect(startButton).toBeDisabled()

    fireEvent.click(screen.getByRole('checkbox'))
    expect(startButton).toBeEnabled()

    fireEvent.click(startButton)
    expect(onStart).toHaveBeenCalledTimes(1)
  })
})
