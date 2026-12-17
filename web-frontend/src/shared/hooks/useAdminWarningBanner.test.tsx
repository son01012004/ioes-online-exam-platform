import { act, render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { useState } from 'react'
import { useAdminWarningBanner } from './useAdminWarningBanner'

function Banner() {
  const { warning, dismiss } = useAdminWarningBanner()
  const [count, setCount] = useState(0)
  return (
    <div>
      <button onClick={() => setCount((c) => c + 1)}>count</button>
      <span>count:{count}</span>
      {warning && <div role="alert">{warning.message}</div>}
      {warning && <button onClick={dismiss}>dismiss</button>}
    </div>
  )
}

describe('useAdminWarningBanner', () => {
  it('shows proctor warning on screen without native alert', () => {
    render(<Banner />)
    act(() => {
      window.dispatchEvent(new CustomEvent('exam-admin-warning', { detail: { message: 'CANH BAO GIAM THI' } }))
    })
    expect(screen.getByRole('alert').textContent).toContain('CANH BAO GIAM THI')
  })

  it('can dismiss the warning', () => {
    render(<Banner />)
    act(() => {
      window.dispatchEvent(new CustomEvent('exam-admin-warning', { detail: { message: 'CANH BAO GIAM THI' } }))
    })
    fireEvent.click(screen.getByText('dismiss'))
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
