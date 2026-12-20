import { useCallback, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import Card from '@/features/admin/ui/common/Card'
import Button from '@/shared/ui/atoms/Button/Button'
import { getAnswerOverlap, type AnswerOverlapResponse } from '@/features/analytics/api'

interface AnswerOverlapPanelProps {
  exams: { id: string; title: string }[]
}

type CacheState = 'HIT' | 'MISS' | 'UNKNOWN'

export const AnswerOverlapPanel = ({ exams }: AnswerOverlapPanelProps) => {
  const [examId, setExamId] = useState(exams[0]?.id ?? '')
  const [report, setReport] = useState<AnswerOverlapResponse | null>(null)
  const [cache, setCache] = useState<CacheState>('UNKNOWN')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!examId && exams.length > 0) setExamId(exams[0].id)
  }, [examId, exams])

  const load = useCallback(async () => {
    if (!examId) return
    setLoading(true)
    setError(null)
    try {
      const { payload, cache: nextCache } = await getAnswerOverlap(examId)
      setReport(payload.data)
      setCache(nextCache)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu trùng đáp án')
    } finally {
      setLoading(false)
    }
  }, [examId])

  useEffect(() => {
    load()
  }, [load])

  const cacheColor = cache === 'HIT' ? '#16a34a' : cache === 'MISS' ? '#f59e0b' : '#6b7280'

  return (
    <Card style={{ padding: '20px', marginTop: '20px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
        <div>
          <h3 style={{ margin: 0 }}>Phân tích trùng đáp án</h3>
          <p style={{ margin: '6px 0 0', color: 'var(--muted-foreground)', fontSize: '0.875rem' }}>
            Bộ nhớ đệm 60 giây — quan sát trạng thái <code>X-Cache</code> khi bấm làm mới.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span
            data-testid="answer-overlap-cache-badge"
            style={{ fontSize: '0.75rem', padding: '4px 8px', borderRadius: '999px', color: '#fff', background: cacheColor }}
          >
            X-Cache: {cache} · TTL 60s
          </span>
          <Button
            onClick={load}
            disabled={!examId || loading}
            size="sm"
            variant="outline"
            style={{ width: 'auto', padding: '0.5rem 0.75rem', fontSize: '0.8rem' }}
            data-testid="answer-overlap-refresh"
          >
            <RefreshCw className={loading ? 'w-4 h-4 animate-spin' : 'w-4 h-4'} />
            Làm mới
          </Button>
        </div>
      </div>

      <label style={{ display: 'block', marginTop: '14px', fontSize: '0.875rem' }}>
        Đề thi
        <select
          value={examId}
          onChange={(event) => setExamId(event.target.value)}
          style={{ display: 'block', marginTop: '6px', padding: '8px', width: '100%', maxWidth: '480px' }}
        >
          {exams.length === 0 && <option value="">Chưa có đề thi</option>}
          {exams.map((exam) => <option key={exam.id} value={exam.id}>{exam.title}</option>)}
        </select>
      </label>

      {error && <p style={{ color: '#dc2626', marginTop: '12px' }}>{error}</p>}
      {!error && report && (
        <p style={{ marginTop: '14px', color: 'var(--muted-foreground)' }}>
          {report.totalSubmissions} bài nộp · {report.pairs.length} cặp trùng đáp án đáng ngờ
        </p>
      )}
    </Card>
  )
}

export default AnswerOverlapPanel
