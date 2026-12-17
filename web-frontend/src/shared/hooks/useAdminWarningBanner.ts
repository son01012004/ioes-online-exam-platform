import { useCallback, useEffect, useState } from 'react'

export function useAdminWarningBanner() {
  const [warning, setWarning] = useState(null)

  useEffect(() => {
    const handler = (event) => setWarning(event.detail)
    window.addEventListener('exam-admin-warning', handler)
    return () => window.removeEventListener('exam-admin-warning', handler)
  }, [])

  const dismiss = useCallback(() => setWarning(null), [])
  return { warning, dismiss }
}
