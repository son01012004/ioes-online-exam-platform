import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Camera, ArrowLeft, ArrowRight, AlertCircle, MonitorUp } from 'lucide-react';
import { ExamProgressIndicator } from '@/shared/ui/molecules/ExamProgressIndicator/ExamProgressIndicator';
import { ExamInstructionsSection } from '@/shared/ui/sections/ExamInstructionsSection';
import { CameraCheckSection } from '@/shared/ui/sections/CameraCheckSection';
import { ExamReadySection } from '@/shared/ui/sections/ExamReadySection';
import Button from '@/shared/ui/atoms/Button/Button';
import { fetchExamDetails, startExamSession, setCameraReady, setCameraError } from '@/foundation/store/slices/examSlice';
import { screenShareManager, ScreenShareRejectedError } from '@/features/proctoring/api/screenShareManager';
import { RootState, AppDispatch } from '@/foundation/store';
import styles from './ExamPreCheckPage.module.css';

export default function ExamPreCheckPage(): JSX.Element {
  const { examId } = useParams<{ examId: string }>();
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();

  const [currentStep, setCurrentStep] = useState<'loading' | 'instructions' | 'camera-check' | 'screen-check' | 'ready'>('loading');
  const [isCameraWorking, setIsCameraWorking] = useState(false);
  const [screenShareError, setScreenShareError] = useState<string | null>(null);
  const [isScreenSharing, setIsScreenSharing] = useState(false);

  const {
    currentExam,
    status,
    error,
    isCameraReady,
    cameraError
  } = useSelector((state: RootState) => state.exam);

  useEffect(() => {
    if (examId && status !== 'loading' && !currentExam) {
      dispatch(fetchExamDetails(examId));
    }
  }, [examId, status, currentExam, dispatch]);

  useEffect(() => {
    if (status === 'idle' && currentExam) {
      setCurrentStep('instructions');
    }
  }, [status, currentExam]);

  const handleStartCameraCheck = () => {
    setCurrentStep('camera-check');
  };

  const handleCameraReady = (stream: MediaStream) => {
    setIsCameraWorking(true);
    dispatch(setCameraReady(true));
    dispatch(setCameraError(null));
  };

  const handleCameraError = (error: string) => {
    console.error('Camera error:', error);
    setIsCameraWorking(false);
    dispatch(setCameraError(error));
    dispatch(setCameraReady(false));
  };

  const handleStartScreenShare = async () => {
    setScreenShareError(null);
    try {
      await screenShareManager.start(() => {
        setIsScreenSharing(false);
        setScreenShareError('Bạn đã tắt chia sẻ màn hình. Vui lòng chọn lại “Entire Screen”.');
      });
      setIsScreenSharing(true);
    } catch (error) {
      const message = error instanceof ScreenShareRejectedError || error instanceof Error
        ? error.message
        : 'Không thể chia sẻ màn hình';
      setScreenShareError(message);
      setIsScreenSharing(false);
    }
  };

  const handleProceedToExam = async () => {
    if (examId) {
      try {
        await dispatch(startExamSession(examId));
        navigate(`/exam/${examId}/take`);
      } catch (error) {
        console.error('Error starting exam:', error);
      }
    }
  };

  const handleGoBack = () => {
    navigate('/user/home');
  };

  // Loading State
  if (status === 'loading' || currentStep === 'loading') {
    return (
      <div className={styles.loadingContainer}>
        <div className={styles.loadingCard}>
          <div className={styles.loadingSpinner} />
          <h2 className={styles.loadingTitle}>
            Đang tải...
          </h2>
          <p className={styles.loadingText}>
            Vui lòng chờ trong giây lát
          </p>
        </div>
      </div>
    );
  }

  // Error State
  if (error) {
    return (
      <div className={styles.errorContainer}>
        <div className={styles.errorCard}>
          <AlertCircle className={styles.errorIcon} />
          <h2 className={styles.errorTitle}>
            Lỗi
          </h2>
          <p className={styles.errorMessage}>{error}</p>
          <Button onClick={handleGoBack} variant="secondary">
            Quay lại
          </Button>
        </div>
      </div>
    );
  }

  // Main Content
  return (
    <div className={styles.page}>
      <div className={styles.container}>
        {/* Header */}
        <div className={styles.header}>
          <h1 className={styles.title}>
            Kiểm tra trước khi thi
          </h1>
          <p className={styles.subtitle}>
            {currentExam?.title}
          </p>
        </div>

        {/* Progress Indicator */}
        <ExamProgressIndicator currentStep={currentStep} />

        {/* Main Content */}
        <div className={styles.mainContent}>
          {currentStep === 'instructions' && currentExam && (
            <ExamInstructionsSection exam={currentExam} />
          )}

          {currentStep === 'camera-check' && (
            <CameraCheckSection
              onCameraReady={(stream: MediaStream) => handleCameraReady(stream)}
              onCameraError={(error: string) => handleCameraError(error)}
              isCameraWorking={isCameraWorking}
              cameraError={cameraError}
            />
          )}

          {currentStep === 'screen-check' && (
            <div className={styles.screenCheckCard} data-testid="screen-share-precheck">
              <MonitorUp className={styles.screenCheckIcon} />
              <h3>Chia sẻ toàn bộ màn hình</h3>
              <p>
                Chọn <strong>Entire Screen / Toàn bộ màn hình</strong> trong hộp thoại trình duyệt.
                Không chọn một tab hay một cửa sổ riêng lẻ.
              </p>
              {screenShareError && <p className={styles.screenShareError}>{screenShareError}</p>}
              <Button onClick={handleStartScreenShare} variant={isScreenSharing ? 'secondary' : 'primary'}>
                <MonitorUp />
                {isScreenSharing ? 'Đã chia sẻ toàn bộ màn hình' : 'Chọn toàn bộ màn hình'}
              </Button>
            </div>
          )}

          {currentStep === 'ready' && currentExam && (
            <ExamReadySection exam={currentExam} />
          )}
        </div>

        {/* Navigation Buttons */}
        {(currentStep === 'instructions' || currentStep === 'camera-check' || currentStep === 'screen-check') && (
          <div className={styles.navigationContainer}>
            <div className={styles.navigationButtons}>
              <Button
                onClick={handleGoBack}
                variant="secondary"
                className={styles.navigationButton}
              >
                <ArrowLeft />
                Quay lại
              </Button>

              {currentStep === 'instructions' && (
                <Button
                  onClick={handleStartCameraCheck}
                  className={styles.navigationButton}
                >
                  Kiểm tra camera
                  <Camera />
                </Button>
              )}

              {currentStep === 'camera-check' && isCameraWorking && (
                <Button
                  onClick={() => setCurrentStep('screen-check')}
                  className={styles.navigationButton}
                >
                  Tiếp tục
                </Button>
              )}

              {currentStep === 'screen-check' && isScreenSharing && (
                <Button
                  onClick={() => setCurrentStep('ready')}
                  className={styles.navigationButton}
                >
                  Tiếp tục
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Final Action Button */}
        {currentStep === 'ready' && (
          <div className={styles.finalActionContainer}>
            <Button
              onClick={handleProceedToExam}
              className={styles.finalActionButton}
            >
              Bắt đầu làm bài
              <ArrowRight />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
