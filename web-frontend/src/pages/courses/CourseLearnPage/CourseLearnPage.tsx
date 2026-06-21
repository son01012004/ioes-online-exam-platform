import { useState, useEffect } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle, Clock, ChevronLeft, ChevronRight, Award, AlertCircle, Menu, X as CloseIcon, Video, FileQuestion, FileText, CheckCircle2 } from 'lucide-react'
import courseApi, { Course, Material, Progress, Quiz } from '@/features/courses/api'
import { awardCourseCompletion } from '@/features/rewards/api'
import { useAppSelector } from '@/foundation/store/hooks'
import styles from './CourseLearnPage.module.css'

type ProgressState = Progress & {
  progressPercentage?: number;
  completedMaterials?: string[];
  lastAccessedAt?: string;
};

const COURSE_COMPLETION_REWARD = Number(import.meta.env.VITE_COURSE_COMPLETION_REWARD ?? 100);

export default function CourseLearnPage(): JSX.Element {
  const { courseId } = useParams<{ courseId: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const { user } = useAppSelector((state) => state.auth)
  
  const [course, setCourse] = useState<Course | null>(null)
  const [materials, setMaterials] = useState<Material[]>([])
  const [progress, setProgress] = useState<ProgressState | null>(null)
  const [currentMaterial, setCurrentMaterial] = useState<Material | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [quiz, setQuiz] = useState<Quiz | null>(null)
  const [isQuizStarted, setIsQuizStarted] = useState(false)
  const [quizAnswers, setQuizAnswers] = useState<Record<string, Set<string>>>({})
  const [isSubmittingQuiz, setIsSubmittingQuiz] = useState(false)
  const [quizScore, setQuizScore] = useState<number | null>(null)
  const [quizSubmitError, setQuizSubmitError] = useState<string | null>(null)
  const [quizValidationError, setQuizValidationError] = useState<string | null>(null)
  const [videoAspectRatio, setVideoAspectRatio] = useState<number | null>(null)
  const [currentQuizQuestionIndex, setCurrentQuizQuestionIndex] = useState(0)
  const [completingMaterial, setCompletingMaterial] = useState(false)
  const [hasFetched, setHasFetched] = useState(false)
  const [hasAwardedCompletion, setHasAwardedCompletion] = useState(false)
  const [isAwardingTokens, setIsAwardingTokens] = useState(false)
  const [awardMessage, setAwardMessage] = useState<string | null>(null)
  const [awardError, setAwardError] = useState<string | null>(null)
  const API_BASE_URL = `${import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'}/api/v1`

  const resolveMaterialFileUrl = (storageKey?: string, fallbackUrl?: string): string | undefined => {
    if (fallbackUrl) return fallbackUrl
    if (!storageKey) return undefined
    // If it's already an absolute URL (including MinIO), return as is
    if (/^https?:\/\//i.test(storageKey)) return storageKey
    // For legacy local paths, keep existing logic
    if (storageKey.startsWith('/api/materials/files/')) {
      return `${API_BASE_URL}${storageKey.replace('/api', '')}`
    }
    if (storageKey.startsWith('materials/files/')) {
      return `${API_BASE_URL}/${storageKey}`
    }
    const parts = storageKey.split('/')
    const filename = parts[parts.length - 1] || storageKey
    return `${API_BASE_URL}/materials/files/${encodeURIComponent(filename)}`
  }

  const getDerivedCompletedCount = (total: number, percent: number): number => {
    if (!Number.isFinite(percent) || total <= 0) return 0
    if (percent >= 100) return total
    const approx = Math.round((percent / 100) * total)
    return Math.min(Math.max(approx, 0), total)
  }

  const getPercentComplete = (value?: ProgressState | null): number => {
    if (!value) {
      return 0
    }
    const rawPercent =
      value.percentComplete ??
      value.progressPercentage ??
      (value as any).progress ??
      0
    const numericPercent = Number(rawPercent)
    return Number.isFinite(numericPercent) ? numericPercent : 0
  }

  const normalizeProgress = (data: any): ProgressState | null => {
    if (!data) {
      return null
    }
    const percent = Number(
      data?.percentComplete ?? data?.progressPercentage ?? data?.progress ?? 0
    )
    const normalizedPercent = Number.isFinite(percent) ? percent : 0
    const completedMaterials = Array.isArray(data?.completedMaterials)
      ? data.completedMaterials
      : []

    return {
      ...data,
      percentComplete: normalizedPercent,
      progressPercentage: normalizedPercent,
      completedMaterials,
    } as ProgressState
  }

  const handleCourseCompletionReward = async (): Promise<void> => {
    if (!user?.id || !courseId) {
      return
    }

    setIsAwardingTokens(true)
    setAwardMessage(null)
    setAwardError(null)

    try {
      const transaction = await awardCourseCompletion({
        userId: user.id,
        courseId,
        amount: COURSE_COMPLETION_REWARD,
      })

      setHasAwardedCompletion(true)
      const awardedAmountRaw =
        transaction?.amount ??
        transaction?.tokensAwarded ??
        COURSE_COMPLETION_REWARD
      const awardedAmount = Number.isFinite(Number(awardedAmountRaw))
        ? Number(awardedAmountRaw)
        : COURSE_COMPLETION_REWARD
      setAwardMessage(
        `Bạn đã nhận ${awardedAmount} LEARN khi hoàn thành khóa học${course?.title ? ` "${course.title}"` : ''
        }.`
      )
    } catch (rewardErr: unknown) {
      const message =
        rewardErr instanceof Error
          ? rewardErr.message
          : (rewardErr as { message?: string })?.message || 'Không thể cộng token phần thưởng.'
      setAwardError(message)
    } finally {
      setIsAwardingTokens(false)
    }
  }

  const handleRetryAward = () => {
    if (isAwardingTokens) {
      return
    }
    void handleCourseCompletionReward()
  }

  const percentComplete = getPercentComplete(progress)
  const completedMaterialsCount = (() => {
    const listCount = Array.isArray(progress?.completedMaterials) ? progress!.completedMaterials!.length : 0
    const derived = getDerivedCompletedCount(materials.length, percentComplete)
    return Math.max(listCount, derived)
  })()

  const rewardBanner = (() => {
    if (isAwardingTokens) {
      return (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--space-3)',
          padding: '10px var(--space-6)',
          background: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
          color: 'white',
          fontSize: '14px',
          fontWeight: 500,
          flexShrink: 0,
        }}>
          <Award size={18} />
          <span>Đang cộng token phần thưởng cho bạn...</span>
        </div>
      )
    }

    if (awardMessage) {
      return (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--space-3)',
          padding: '10px var(--space-6)',
          background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
          color: 'white',
          fontSize: '14px',
          fontWeight: 500,
          flexShrink: 0,
        }}>
          <Award size={18} />
          <span>{awardMessage}</span>
        </div>
      )
    }

    if (awardError) {
      return (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--space-3)',
          padding: '10px var(--space-6)',
          background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
          color: 'white',
          fontSize: '14px',
          fontWeight: 500,
          flexShrink: 0,
        }}>
          <AlertCircle size={18} />
          <span style={{ flex: 1 }}>{awardError}</span>
          <button
            type="button"
            onClick={handleRetryAward}
            disabled={isAwardingTokens}
            style={{
              padding: '4px 16px',
              background: 'rgba(255,255,255,0.2)',
              color: 'white',
              border: '1px solid rgba(255,255,255,0.3)',
              borderRadius: 'var(--radius)',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Thử lại
          </button>
        </div>
      )
    }

    return null
  })()

  // ✅ FIX: Add guard to prevent duplicate fetch
  useEffect(() => {
    if (courseId && !hasFetched) {
      fetchCourseData()
      setHasFetched(true)
    }
  }, [courseId, hasFetched])

  // ✅ FIX: Separate effect for material selection (doesn't re-fetch course data)
  useEffect(() => {
    const materialId = searchParams.get('material')
    if (materialId && materials.length > 0) {
      const material = materials.find(m => m.id === materialId)
      if (material) {
        setCurrentMaterial(material)
        loadMaterialContent(material)
      }
    } else if (materials.length > 0 && !currentMaterial) {
      // Load first material by default
      setCurrentMaterial(materials[0])
      loadMaterialContent(materials[0])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, materials.length])

  const fetchCourseData = async () => {
    if (!courseId) return
    
    try {
      setLoading(true)
      
      // Fetch course details
      const courseResponse = await courseApi.getCourseById(courseId)
      setCourse(courseResponse.data ?? null)

      // Fetch materials
      const materialsResponse = await courseApi.getCourseMaterials(courseId)
      let fetchedMaterials: Material[] = (materialsResponse.data ?? [])

      // Also fetch quizzes of course and append as "quiz materials" so UI có thể hiển thị/navigate
      try {
        const quizzesRes = await courseApi.getCourseQuizzes(courseId)
        const quizzes = (quizzesRes.data ?? []) as any[]
        const quizAsMaterials: Material[] = quizzes.map((q) => ({
          id: q.id,
          title: q.title || 'Quiz',
          type: 'quiz',
          description: q.description,
          displayOrder: (q.displayOrder ?? 10_000) as number,
        }))
        fetchedMaterials = [...fetchedMaterials, ...quizAsMaterials]
      } catch (e) {
        // nếu API quiz chữ sắn sàng, bỏ qua
        // console.warn('Unable to load quizzes for course', e)
      }

      const sortedMaterials = fetchedMaterials.sort((a, b) => {
        const orderA = a.order ?? a.displayOrder ?? 0
        const orderB = b.order ?? b.displayOrder ?? 0
        return orderA - orderB
      })
      setMaterials(sortedMaterials)

      // Fetch progress
      if (user?.id) {
        try {
          const progressResponse = await courseApi.getStudentProgress(user.id, courseId)
          const normalizedProgress = normalizeProgress(progressResponse.data)
          setProgress(normalizedProgress)
          setHasAwardedCompletion(getPercentComplete(normalizedProgress) >= 100)
        } catch (err) {
          // Backend có thể trả 404/500 khi chưa có progress
          const fallbackProgress = normalizeProgress({
            id: '',
            studentId: user.id,
            courseId,
            completedMaterials: [] as string[],
            percentComplete: 0,
            progressPercentage: 0,
            lastAccessedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          } as ProgressState)
          setProgress(fallbackProgress)
          setHasAwardedCompletion(false)
        }
      }

      setError(null)
    } catch (err: any) {
      console.error('Error fetching course data:', err)
      setError(err.message || 'Không thể tải thông tin khóa học')
    } finally {
      setLoading(false)
    }
  }

  const loadMaterialContent = async (material: Material) => {
    if (material.type === 'quiz') {
      // Load quiz content
      try {
        const quizResponse = await courseApi.getQuizDetails(material.id)
        setQuiz(quizResponse.data ?? null)
        // Reset quiz-related states when switching materials
        setIsQuizStarted(false)
        setQuizAnswers({})
        setQuizScore(null)
        setQuizSubmitError(null)
        setQuizValidationError(null)
        setCurrentQuizQuestionIndex(0)
        // Restore last result for completed quiz so user can review score/answers
        try {
          if (isMaterialCompleted(material.id)) {
            const storageKey = `quiz:lastResult:${user?.id}:${material.id}`
            const raw = localStorage.getItem(storageKey)
            if (raw) {
              const parsed = JSON.parse(raw) as { score?: number; answers?: Record<string, string[]> }
              if (typeof parsed?.score === 'number') {
                setQuizScore(parsed.score)
              }
              if (parsed?.answers && typeof parsed.answers === 'object') {
                const restored: Record<string, Set<string>> = {}
                Object.entries(parsed.answers).forEach(([qid, arr]) => {
                  restored[qid] = new Set<string>(Array.isArray(arr) ? arr : [])
                })
                setQuizAnswers(restored)
              }
            }
          }
        } catch { /* ignore */ }
      } catch (err) {
        console.error('Error loading quiz:', err)
      }
    } else {
      setQuiz(null)
      setIsQuizStarted(false)
      setQuizAnswers({})
      setQuizScore(null)
      setQuizSubmitError(null)
      setQuizValidationError(null)
      setCurrentQuizQuestionIndex(0)
    }
  }

  const handleMaterialSelect = (material: Material) => {
    setCurrentMaterial(material)
    setSearchParams({ material: material.id })
    loadMaterialContent(material)
  }

  const toggleAnswer = (questionId: string, optionId: string) => {
    // Prevent editing if quiz is already completed
    if (currentMaterial?.type === 'quiz' && isMaterialCompleted(currentMaterial.id)) {
      return
    }
    setQuizAnswers(prev => {
      // Enforce single-choice: selecting an option replaces any previous one
      const next = new Set<string>()
      next.add(optionId)
      return { ...prev, [questionId]: next }
    })
  }

  const handleSubmitQuiz = async () => {
    if (!quiz || !user?.id) return
    // Validate: require all questions answered
    const unansweredIndexes: number[] = []
    quiz.questions.forEach((q, idx) => {
      if (!(quizAnswers[q.id]?.size > 0)) unansweredIndexes.push(idx)
    })
    if (unansweredIndexes.length > 0) {
      setQuizValidationError(`Bạn còn ${unansweredIndexes.length} câu chưa trả lời. Hãy hoàn thành trước khi nộp.`)
      setCurrentQuizQuestionIndex(unansweredIndexes[0])
      return
    } else {
      setQuizValidationError(null)
    }
    setIsSubmittingQuiz(true)
    setQuizSubmitError(null)
    try {
      const payload = Object.fromEntries(
        (quiz.questions || []).map(q => [q.id, Array.from(quizAnswers[q.id] || [])])
      )
      const result = await courseApi.submitQuiz(quiz.id, {
        studentId: user.id,
        answers: payload
      })
      const scoreValue =
        typeof result.data?.score === 'number'
          ? result.data.score
          : Number((result.data as any)?.score ?? 0)
      setQuizScore(Number.isFinite(scoreValue) ? scoreValue : 0)
      // Save last result locally to support review on revisit
      try {
        const storageKey = `quiz:lastResult:${user.id}:${quiz.id}`
        const last = {
          score: Number.isFinite(scoreValue) ? scoreValue : 0,
          submittedAt: new Date().toISOString(),
          answers: payload
        }
        localStorage.setItem(storageKey, JSON.stringify(last))
      } catch { /* ignore */ }

      // Refresh progress after submit
      if (courseId) {
        try {
          // Cập nhật tiến độ cho bài quiz (chỉ khi điểm >= passingScore)
          if (scoreValue >= (quiz.passingScore || 0)) {
            await courseApi.updateProgress(user.id, courseId, quiz.id)
          }
          const progressResponse = await courseApi.getStudentProgress(user.id, courseId)
          const normalized = normalizeProgress(progressResponse.data)
          const previousPercent = getPercentComplete(progress)
          setProgress(normalized)
          const newPercent = getPercentComplete(normalized)
          if (!hasAwardedCompletion && previousPercent < 100 && newPercent >= 100) {
            await handleCourseCompletionReward()
          }
        } catch (err) {
          console.warn('Unable to refresh progress after quiz submission', err)
        }
      }

      // Business rule: quiz submission completes the course and prevents retake
      // Locally mark all materials as completed and percent to 100 to lock quiz UI
      setProgress(prev => {
        const allIds = materials.map(m => m.id)
        const completedSet = new Set<string>([
          ...(prev?.completedMaterials ?? []),
          ...allIds,
        ])
        const updated: ProgressState = {
          ...(prev ?? {
            id: '',
            studentId: user?.id ?? '',
            courseId: courseId as string,
            percentComplete: 0,
            updatedAt: new Date().toISOString(),
          }),
          percentComplete: 100,
          progressPercentage: 100,
          completedMaterials: Array.from(completedSet),
        }
        return updated
      })
      if (!hasAwardedCompletion) {
        await handleCourseCompletionReward()
      }
    } catch (err: any) {
      console.error('Error submitting quiz:', err)
      setQuizSubmitError(err?.message || 'Không thể nộp bài quiz, vui lòng thử lại.')
    } finally {
      setIsSubmittingQuiz(false)
    }
  }

  const handleMarkComplete = async () => {
    if (!currentMaterial || !user?.id || !courseId) return
    
    const previousPercent = getPercentComplete(progress)
    setCompletingMaterial(true)
    try {
      const response = await courseApi.updateProgress(
        user.id,
        courseId,
        currentMaterial.id
      )
      const normalizedProgress = normalizeProgress(response.data)
      setProgress(normalizedProgress)

      const newPercent = getPercentComplete(normalizedProgress)
      if (!hasAwardedCompletion && previousPercent < 100 && newPercent >= 100) {
        await handleCourseCompletionReward()
      }
      
      // Move to next material
      const currentIndex = materials.findIndex(m => m.id === currentMaterial.id)
      if (currentIndex < materials.length - 1) {
        handleMaterialSelect(materials[currentIndex + 1])
      }
    } catch (err) {
      console.error('Error marking material complete:', err)
      alert('Không thể cập nhạt tiẟn độ')
    } finally {
      setCompletingMaterial(false)
    }
  }

  const handlePrevious = () => {
    if (!currentMaterial) return
    const currentIndex = materials.findIndex(m => m.id === currentMaterial.id)
    if (currentIndex > 0) {
      handleMaterialSelect(materials[currentIndex - 1])
    }
  }

  const handleNext = () => {
    if (!currentMaterial) return
    const currentIndex = materials.findIndex(m => m.id === currentMaterial.id)
    if (currentIndex < materials.length - 1) {
      handleMaterialSelect(materials[currentIndex + 1])
    }
  }

  const getMaterialIcon = (type: string) => {
    switch (type) {
      case 'video': return <Video size={20} />
      case 'quiz': return <FileQuestion size={20} />
      case 'document': return <FileText size={20} />
      default: return <FileText size={20} />
    }
  }

  const isMaterialCompleted = (materialId: string) => {
    // If it's a quiz material, require explicit completion from backend
    const target = materials.find(m => m.id === materialId)
    const completed = progress?.completedMaterials || []
    if (target?.type === 'quiz') {
      return Array.isArray(completed) && completed.includes(materialId)
    }
    // Non-quiz: Prefer explicit list, else fallback by derived percent
    if (Array.isArray(completed) && completed.includes(materialId)) return true
    const total = materials.length
    if (total === 0) return false
    const derivedCount = getDerivedCompletedCount(total, percentComplete)
    if (derivedCount <= 0) return false
    const index = materials.findIndex(m => m.id === materialId)
    return index > -1 && index < derivedCount
  }

  const getCurrentMaterialIndex = () => {
    if (!currentMaterial) return 0
    return materials.findIndex(m => m.id === currentMaterial.id) + 1
  }

  if (loading) {
    return (
      <div className={styles['learn-loading']}>
        <div className={styles.spinner} />
        <p style={{ fontSize: '14px', fontWeight: 500, color: 'var(--muted-foreground)' }}>Đang tải bài học...</p>
      </div>
    )
  }

  if (error || !course || !currentMaterial) {
    return (
      <div className={styles['learn-error']}>
        <div className={styles['learn-error-icon']}>
          <AlertCircle size={32} />
        </div>
        <p className={styles['learn-error-msg']}>{error || 'Không tìm thấy bài học'}</p>
        <button className={styles['learn-go-back-btn']} onClick={() => navigate(`/user/courses/${courseId}`)}>
          Quay lại khóa học
        </button>
      </div>
    )
  }

  return (
    <div className={styles['learn-page']}>
      {/* Header */}
      <header className={styles['learn-header']}>
        <button
          className={styles['learn-back-btn']}
          onClick={() => navigate(`/user/courses/${courseId}`)}
          title="Quay lại"
        >
          <ArrowLeft size={18} />
        </button>

        <div className={styles['learn-header-info']}>
          <h1 className={styles['learn-header-title']}>{course.title}</h1>
          <p className={styles['learn-header-subtitle']}>Bài {getCurrentMaterialIndex()} / {materials.length}</p>
        </div>

        <div className={styles['learn-progress-wrap']}>
          <div className={styles['learn-progress-bar']}>
            <div
              className={`${styles['learn-progress-fill']} ${percentComplete >= 100 ? styles.complete : styles.partial}`}
              style={{ width: `${percentComplete}%` }}
            />
          </div>
          <span className={styles['learn-progress-text']}>{percentComplete}%</span>
        </div>

        <button
          className={`${styles['learn-sidebar-toggle']} ${sidebarOpen ? styles.open : styles.closed}`}
          onClick={() => setSidebarOpen(!sidebarOpen)}
          title={sidebarOpen ? 'Ẩn danh sách' : 'Hiện danh sách'}
        >
          {sidebarOpen ? <CloseIcon size={18} /> : <Menu size={18} />}
        </button>
      </header>

      {/* Reward Banner */}
      {rewardBanner}

      {/* Completion Reward Banner */}
      {!isAwardingTokens && !awardMessage && !awardError && (() => {
        const hasQuiz = materials.some(m => m.type === 'quiz')
        const firstIncompleteQuiz = materials.find(m => m.type === 'quiz' && !isMaterialCompleted(m.id))
        const allowReward = percentComplete >= 100 && !hasAwardedCompletion && (!hasQuiz || !firstIncompleteQuiz)
        return allowReward
      })() && (
        <div className={`${styles['reward-banner']} ${styles.purple}`}>
          <Award size={18} />
          <span>Bạn đã hoàn thành 100% khóa học. Nhấn để nhận {COURSE_COMPLETION_REWARD} LEARN.</span>
          <button onClick={() => { void handleCourseCompletionReward() }}>Nhận thưởng</button>
        </div>
      )}

      {/* Quiz pending banner */}
      {!isAwardingTokens && !awardMessage && !awardError && percentComplete >= 100 && !hasAwardedCompletion && materials.some(m => m.type === 'quiz' && !isMaterialCompleted(m.id)) && (
        <div className={`${styles['reward-banner']} ${styles.warning}`}>
          <FileQuestion size={18} />
          <span>Bạn cần hoàn thành bài quiz cuối cùng trước khi nhận thưởng.</span>
          <button
            onClick={() => {
              const pending = materials.find(m => m.type === 'quiz' && !isMaterialCompleted(m.id))
              if (pending) handleMaterialSelect(pending)
            }}
          >
            Làm quiz ngay
          </button>
        </div>
      )}

      {/* Content Area */}
      <div className={styles['learn-content']}>
        {/* Main Content */}
        <div className={styles['learn-main']}>
          {/* Material Content */}
          <div>
            {/* Video */}
            {currentMaterial.type === 'video' && (
              <div className={styles['video-container']}>
                <video
                  controls
                  autoPlay
                  key={currentMaterial.id}
                  className={styles['video-player']}
                  playsInline
                  onLoadedMetadata={(e) => {
                    const v = e.currentTarget
                    if (v?.videoWidth && v?.videoHeight) {
                      const ratio = v.videoWidth / v.videoHeight
                      if (Number.isFinite(ratio) && ratio > 0) {
                        setVideoAspectRatio(ratio)
                      }
                    }
                  }}
                >
                  <source
                    src={resolveMaterialFileUrl(currentMaterial.storageKey, currentMaterial.videoUrl || currentMaterial.contentUrl) || ''}
                    type="video/mp4"
                  />
                  Trình duyệt của bạn không hỗ trợ video.
                </video>
              </div>
            )}

            {/* Image */}
            {currentMaterial.type === 'image' && (
              <div className={styles['image-container']}>
                <img
                  alt={currentMaterial.title}
                  src={resolveMaterialFileUrl(currentMaterial.storageKey, currentMaterial.contentUrl) || ''}
                  className={styles['image-content']}
                />
              </div>
            )}

            {/* Document/Text */}
            {(currentMaterial.type === 'document' || currentMaterial.type === 'text') && (
              <div className={styles['document-card']}>
                <div className={styles['document-header']}>
                  <div className={styles['document-icon']}>
                    <FileText size={20} />
                  </div>
                  <h2 className={styles['document-title']}>{currentMaterial.title}</h2>
                </div>
                {currentMaterial.description && (
                  <div className={styles['document-body']}>
                    <p className={styles['document-text']}>
                      {currentMaterial.description ?? currentMaterial.content}
                    </p>
                  </div>
                )}
                {(currentMaterial.contentUrl || currentMaterial.storageKey) && (
                  <div className={styles['document-footer']}>
                    <a
                      href={resolveMaterialFileUrl(currentMaterial.storageKey, currentMaterial.contentUrl) || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles['document-download-btn']}
                    >
                      <FileText size={15} />
                      Tải tài liệu
                    </a>
                  </div>
                )}
              </div>
            )}

            {/* Quiz Overview */}
            {currentMaterial.type === 'quiz' && quiz && !isQuizStarted && (
              <div className={styles['quiz-overview']}>
                <div className={styles['quiz-overview-header']}>
                  <div className={styles['quiz-overview-icon']}>
                    <FileQuestion size={28} />
                  </div>
                  <div>
                    <h2 className={styles['quiz-overview-title']}>{quiz.title}</h2>
                    {quiz.description && <p className={styles['quiz-overview-desc']}>{quiz.description}</p>}
                  </div>
                </div>

                <div className={styles['quiz-meta-list']}>
                  {quiz.timeLimit && (
                    <div className={`${styles['quiz-meta-item']} ${styles.time}`}>
                      <Clock size={17} />
                      <span>Thời gian: {quiz.timeLimit} phút</span>
                    </div>
                  )}
                  <div className={`${styles['quiz-meta-item']} ${styles.questions}`}>
                    <FileQuestion size={17} />
                    <span>{quiz.questions.length} câu hỏi</span>
                  </div>
                  <div className={`${styles['quiz-meta-item']} ${styles.passing}`}>
                    <Award size={17} />
                    <span>Điểm đạt: {quiz.passingScore}%</span>
                  </div>
                </div>

                <div className={styles['quiz-note']}>
                  Bạn cần đạt ít nhất {quiz.passingScore}% để hoàn thành bài quiz này.
                </div>

                <button
                  className={styles['quiz-start-btn']}
                  onClick={() => setIsQuizStarted(true)}
                  disabled={isMaterialCompleted(currentMaterial.id)}
                >
                  {isMaterialCompleted(currentMaterial.id) ? 'Đã hoàn thành (chỉ xem lại)' : 'Bắt đầu làm bài'}
                </button>
              </div>
            )}

            {/* Quiz Active */}
            {currentMaterial.type === 'quiz' && quiz && isQuizStarted && quizScore === null && !isMaterialCompleted(currentMaterial.id) && (
              <div className={styles['quiz-layout']}>
                {/* Validation error */}
                {quizValidationError && (
                  <div className={styles['quiz-validation-error']}>
                    <AlertCircle size={18} style={{ color: '#dc2626', flexShrink: 0 }} />
                    <span>{quizValidationError}</span>
                  </div>
                )}

                {/* Question */}
                <div className={styles['quiz-question-card']}>
                  {(() => {
                    const currentQ = quiz.questions[currentQuizQuestionIndex]
                    if (!currentQ) return null
                    const currentAnswer = quizAnswers[currentQ.id] || new Set()

                    return (
                      <>
                        <div className={styles['quiz-question-header']}>
                          <div>
                            <span className={styles['quiz-question-badge']}>
                              Câu {currentQuizQuestionIndex + 1}/{quiz.questions.length}
                            </span>
                          </div>
                          <span className={styles['quiz-type-badge']}>
                            <CheckCircle2 size={13} />
                            Trắc nghiệm
                          </span>
                        </div>

                        <h3 className={styles['quiz-question-text']}>{currentQ.content}</h3>

                        <div className={styles['quiz-options']}>
                          {currentQ.options.map((opt, optIdx) => {
                            const isSelected = currentAnswer.has(opt.id)
                            return (
                              <label
                                key={opt.id}
                                className={`${styles['quiz-option']} ${isSelected ? styles.selected : ''}`}
                              >
                                <input
                                  type="radio"
                                  name={`quiz-q-${currentQ.id}`}
                                  checked={isSelected}
                                  disabled={isMaterialCompleted(currentMaterial.id)}
                                  onChange={() => {
                                    if (isMaterialCompleted(currentMaterial.id)) return
                                    toggleAnswer(currentQ.id, opt.id)
                                  }}
                                />
                                <span className={styles['quiz-option-label']}>
                                  {String.fromCharCode(65 + optIdx)}.
                                </span>
                                <span className={styles['quiz-option-text']}>{opt.content}</span>
                                {isSelected && (
                                  <CheckCircle2 className={styles['quiz-option-check']} size={18} />
                                )}
                              </label>
                            )
                          })}
                        </div>

                        <div className={`${styles['quiz-answer-status']} ${currentAnswer.size > 0 ? styles.answered : ''}`}>
                          <span>
                            {currentAnswer.size > 0 ? (
                              <>
                                <CheckCircle2 size={15} style={{ marginRight: 5, verticalAlign: 'middle' }} />
                                Đã trả lời
                              </>
                            ) : 'Chưa trả lời'}
                          </span>
                        </div>
                      </>
                    )
                  })()}

                  {/* Navigation */}
                  <div className={styles['quiz-nav']}>
                    <button
                      className={`${styles['quiz-nav-btn']} ${styles.prev}`}
                      onClick={() => setCurrentQuizQuestionIndex(Math.max(0, currentQuizQuestionIndex - 1))}
                      disabled={currentQuizQuestionIndex === 0}
                    >
                      <ChevronLeft size={16} />
                      Câu trước
                    </button>
                    <button
                      className={`${styles['quiz-nav-btn']} ${styles.next}`}
                      onClick={() => setCurrentQuizQuestionIndex(Math.min(quiz.questions.length - 1, currentQuizQuestionIndex + 1))}
                      disabled={currentQuizQuestionIndex === quiz.questions.length - 1}
                    >
                      Câu sau
                      <ChevronRight size={16} />
                    </button>
                    <button
                      className={`${styles['quiz-nav-btn']} ${styles.submit}`}
                      onClick={handleSubmitQuiz}
                      disabled={isSubmittingQuiz}
                    >
                      {isSubmittingQuiz ? 'Đang nộp...' : 'Nộp bài'}
                    </button>
                  </div>
                </div>

                {/* Question Navigator */}
                <div className={styles['quiz-navigator']}>
                  <h3 className={styles['quiz-nav-title']}>Danh sách câu hỏi</h3>
                  <div className={styles['quiz-nav-grid']}>
                    {quiz.questions.map((q, idx) => {
                      const isAnswered = (quizAnswers[q.id]?.size || 0) > 0
                      const isCurrent = idx === currentQuizQuestionIndex
                      return (
                        <button
                          key={q.id}
                          className={`${styles['quiz-nav-item']} ${isCurrent ? styles.current : ''} ${isAnswered ? styles.answered : ''}`}
                          onClick={() => setCurrentQuizQuestionIndex(idx)}
                        >
                          {idx + 1}
                        </button>
                      )
                    })}
                  </div>
                  <div className={styles['quiz-nav-legend']}>
                    <div className={styles['quiz-nav-legend-list']}>
                      <div className={styles['quiz-nav-legend-item']}>
                        <div className={`${styles['legend-dot']} ${styles.answered}`} />
                        <span>Đã trả lời</span>
                      </div>
                      <div className={styles['quiz-nav-legend-item']}>
                        <div className={`${styles['legend-dot']} ${styles.current}`} />
                        <span>Câu hiện tại</span>
                      </div>
                      <div className={styles['quiz-nav-legend-item']}>
                        <div className={`${styles['legend-dot']} ${styles.unanswered}`} />
                        <span>Chưa trả lời</span>
                      </div>
                    </div>
                  </div>
                  <div className={styles['quiz-nav-progress']}>
                    <p className={styles['quiz-nav-progress-text']}>
                      Tiến độ: {Object.values(quizAnswers).filter(s => s.size > 0).length}/{quiz.questions.length}
                    </p>
                    <div className={styles['quiz-nav-progress-bar']}>
                      <div
                        className={styles['quiz-nav-progress-fill']}
                        style={{ width: `${(Object.values(quizAnswers).filter(s => s.size > 0).length / quiz.questions.length) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Quiz Result */}
            {currentMaterial.type === 'quiz' && quiz && quizScore !== null && (
              <div className={styles['quiz-result']}>
                <div className={`${styles['quiz-score-circle']} ${quizScore >= (quiz.passingScore || 0) ? styles.pass : styles.fail}`}>
                  {quizScore}%
                </div>
                <h3 className={`${styles['quiz-result-title']} ${quizScore >= (quiz.passingScore || 0) ? styles.pass : styles.fail}`}>
                  {quizScore >= (quiz.passingScore || 0) ? 'Chúc mừng! Bạn đã đạt' : 'Chưa đạt'}
                </h3>
                <p className={styles['quiz-result-desc']}>
                  {quizScore >= (quiz.passingScore || 0)
                    ? `Bạn đã vượt qua bài quiz với ${quizScore}% điểm.`
                    : `Bạn cần đạt tối thiểu ${quiz.passingScore}% để hoàn thành bài quiz.`}
                </p>
                {quizSubmitError && (
                  <div className={styles['quiz-error-box']}>
                    <AlertCircle size={15} />
                    <span>{quizSubmitError}</span>
                  </div>
                )}
                {!isMaterialCompleted(currentMaterial.id) && (
                  <button
                    className={styles['quiz-retry-btn']}
                    onClick={() => {
                      setQuizScore(null)
                      setIsQuizStarted(false)
                      setQuizAnswers({})
                      setCurrentQuizQuestionIndex(0)
                    }}
                  >
                    Làm lại
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Material Info */}
          <div className={styles['material-info-card']}>
            <div className={`${styles['material-info-icon']} ${styles[currentMaterial.type] || styles.default}`}>
              {getMaterialIcon(currentMaterial.type)}
            </div>
            <div className={styles['material-info-content']}>
              <h3 className={styles['material-info-title']}>{currentMaterial.title}</h3>
              {currentMaterial.duration && (
                <p className={styles['material-info-duration']}>
                  <Clock size={12} />
                  {currentMaterial.duration} phút
                </p>
              )}
            </div>
            {isMaterialCompleted(currentMaterial.id) && (
              <div className={styles['material-completed-badge']}>
                <CheckCircle size={14} />
                Đã hoàn thành
              </div>
            )}
          </div>

          {/* Actions */}
          <div className={styles['material-actions']}>
            {!isMaterialCompleted(currentMaterial.id) && currentMaterial.type !== 'quiz' && (
              <button
                className={styles['complete-btn']}
                onClick={handleMarkComplete}
                disabled={completingMaterial}
              >
                <CheckCircle size={16} />
                {completingMaterial ? 'Đang lưu...' : 'Hoàn thành bài học'}
              </button>
            )}
            {currentMaterial.type === 'quiz' && !isMaterialCompleted(currentMaterial.id) && (
              <div className={styles['quiz-hint-box']}>
                <AlertCircle size={15} />
                <span>Hoàn thành bài quiz bằng cách nộp bài.</span>
              </div>
            )}
          </div>

          {/* Prev/Next Navigation */}
          <div className={styles['material-nav']}>
            <button
              className={`${styles['material-nav-btn']} ${styles.prev}`}
              onClick={handlePrevious}
              disabled={getCurrentMaterialIndex() === 1}
            >
              <ChevronLeft size={16} />
              Bài trước
            </button>
            {percentComplete < 100 && (
              <button
                className={`${styles['material-nav-btn']} ${styles.next}`}
                onClick={handleNext}
                disabled={getCurrentMaterialIndex() === materials.length}
              >
                Bài tiếp theo
                <ChevronRight size={16} />
              </button>
            )}
            {percentComplete >= 100 && getCurrentMaterialIndex() === materials.length && (
              <span style={{ color: 'var(--success)', fontWeight: 600, fontSize: '14px' }}>
                Hoàn thành!
              </span>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <div className={`${styles['learn-sidebar']} ${!sidebarOpen ? styles.hidden : ''}`}>
          <div className={styles['learn-sidebar-inner']}>
            <div className={styles['sidebar-header']}>
              <h3 className={styles['sidebar-title']}>Nội dung khóa học</h3>
              <div className={styles['sidebar-progress-row']}>
                <div className={styles['sidebar-progress-bar']}>
                  <div
                    className={styles['sidebar-progress-fill']}
                    style={{ width: `${percentComplete}%` }}
                  />
                </div>
                <span className={styles['sidebar-progress-text']}>
                  {completedMaterialsCount}/{materials.length}
                </span>
              </div>
            </div>

            <div className={styles['sidebar-list']}>
              {materials.map((material, index) => {
                const isActive = material.id === currentMaterial?.id
                const isCompleted = isMaterialCompleted(material.id)
                return (
                  <div
                    key={material.id}
                    className={`${styles['sidebar-item']} ${isActive ? styles.active : ''}`}
                    onClick={() => handleMaterialSelect(material)}
                  >
                    <div className={`${styles['sidebar-item-badge']} ${isCompleted ? styles.completed : isActive ? styles.active : styles.default}`}>
                      {isCompleted ? <CheckCircle size={13} /> : (index + 1)}
                    </div>
                    <div className={styles['sidebar-item-icon']}>
                      {getMaterialIcon(material.type)}
                    </div>
                    <div className={styles['sidebar-item-content']}>
                      <p className={styles['sidebar-item-title']}>{material.title}</p>
                      {material.duration && (
                        <span className={styles['sidebar-item-duration']}>
                          <Clock size={10} />
                          {material.duration} phút
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

