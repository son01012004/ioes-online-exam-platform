import Button from '@/shared/ui/atoms/Button/Button'
import styles from './ExamPreCheckPage.module.css'

interface ExamStartConsentProps {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  onStart: () => void
}

export const CONSENT_TEXT = 'Tôi đồng ý cho hệ thống thu thập ảnh webcam, ảnh chụp màn hình và sự kiện giám sát phục vụ kỳ thi (dữ liệu được lưu tối đa 30 ngày).'

export function ExamStartConsent({ checked, onCheckedChange, onStart }: ExamStartConsentProps): JSX.Element {
  return (
    <div className={styles.finalActionContainer}>
      <label className={styles.consentLabel} data-testid="privacy-consent-checkbox">
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => onCheckedChange(event.target.checked)}
        />
        <span>{CONSENT_TEXT}</span>
      </label>
      <Button
        onClick={onStart}
        disabled={!checked}
        className={styles.finalActionButton}
      >
        Bắt đầu làm bài
      </Button>
    </div>
  )
}

export default ExamStartConsent
