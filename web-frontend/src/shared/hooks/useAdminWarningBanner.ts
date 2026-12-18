import { useCallback, useEffect, useState } from 'react'

export function useAdminWarningBanner() {
  const [warning, setWarning] = useState<{ message: string } | null>(null)

  useEffect(() => {
    const handler = (event: Event) => setWarning((event as CustomEvent<{ message: string }>).detail)
    window.addEventListener('exam-admin-warning', handler)
    return () => window.removeEventListener('exam-admin-warning', handler)
  }, [])

  const dismiss = useCallback(() => setWarning(null), [])
  return { warning, dismiss }
}
