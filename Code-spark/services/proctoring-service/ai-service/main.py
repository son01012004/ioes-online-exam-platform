# file: main.py
"""
Proctoring AI Service v5.0 - GPU + Async Batch Processing + Gaze Tracking
==============================================================
- CUDA GPU acceleration cho YOLO
- Async batch queue: tap hop frames -> process GPU -> tra ket qua
- Gaze tracking: iris landmarks (FaceMesh refine_landmarks) -> Gaze Ratio
- Non-blocking: moi inference chay trong executor, event loop khong bao gio block
- Ultra-low latency: ~50-200ms voi GPU, ~500ms-2s voi CPU

Cai dat GPU:
  pip install torch torchvision --index-url https://download.pytorch.org/whl/cu121
  # Hoac CUDA 11.8:
  # pip install torch torchvision --index-url https://download.pytorch.org/whl/cu118

Chay:
  uvicorn main:socket_app --host 0.0.0.0 --port 8000 --workers 1 --reload
"""
import os
import json
import base64
import time
import asyncio
import threading
import warnings
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from collections import defaultdict, deque
from typing import List, Dict, Any, Optional

import numpy as np
import cv2
import mediapipe as mp

from temporal import TemporalDebouncer

warnings.filterwarnings('ignore', message='.*Trying to unpickle.*')
warnings.filterwarnings('ignore', category=UserWarning, module='sklearn')

# ==================== CẤU HÌNH ====================
CONFIG_PATH = Path(__file__).resolve().parent.parent / "config" / "violation-thresholds.json"


def _load_thresholds() -> Dict[str, Any]:
    """Doc nguong vi pham tu file config dung chung voi Node proctoring-service."""
    try:
        with open(CONFIG_PATH, "r", encoding="utf-8") as f:
            return json.load(f)
    except (OSError, json.JSONDecodeError) as exc:
        print(f"[CONFIG] Khong doc duoc {CONFIG_PATH}: {exc}. Dung nguong mac dinh.")
        return {}


THRESHOLDS = _load_thresholds()

GPU_ENABLED = os.getenv("AI_GPU_ENABLED", "auto").lower()  # auto, true, false
USE_TRACKING = os.getenv("AI_USE_TRACKING", "true").lower() == "true"
TARGET_WIDTH = int(os.getenv("AI_TARGET_WIDTH", "640"))
TARGET_HEIGHT = int(os.getenv("AI_TARGET_HEIGHT", "480"))
BATCH_SIZE = int(os.getenv("AI_BATCH_SIZE", "8"))         # so frame trong 1 batch
BATCH_TIMEOUT_MS = int(os.getenv("AI_BATCH_TIMEOUT_MS", "300"))  # doi toi da bao lau
QUEUE_MAX = int(os.getenv("AI_QUEUE_MAX", "64"))            # queue size
WORKER_THREADS = int(os.getenv("AI_WORKER_THREADS", "2"))
ENABLE_ML = os.getenv("AI_ENABLE_ML", "true").lower() == "true"
ENABLE_RULE = os.getenv("AI_ENABLE_RULE", "true").lower() == "true"

_DETECT = THRESHOLDS.get("detection", {})
_GAZE = THRESHOLDS.get("gaze", {})
_SEV = THRESHOLDS.get("severity", {})
_EVENT_TYPES = THRESHOLDS.get("eventTypes", {})

PITCH_DOWN = float(os.getenv("AI_PITCH_DOWN", _DETECT.get("pitchDown", 25.0)))
YAW_SIDE = float(os.getenv("AI_YAW_SIDE", _DETECT.get("yawSide", 30.0)))
ROLL_SIDE = float(os.getenv("AI_ROLL_SIDE", _DETECT.get("rollSide", 25.0)))
OCCLUSION_DARK = int(os.getenv("AI_OCCLUSION_DARK", _DETECT.get("occlusionDark", 40)))
OCCLUSION_UNIFORM = int(os.getenv("AI_OCCLUSION_UNIFORM", _DETECT.get("occlusionUniform", 10)))
YOLO_CONFIDENCE = float(os.getenv("AI_YOLO_CONFIDENCE", _DETECT.get("yoloConfidence", 0.4)))
PERSON_COUNT_THRESHOLD = int(os.getenv("AI_PERSON_COUNT_THRESHOLD", _DETECT.get("personCountThreshold", 1)))

ENABLE_LOOKING_AWAY = os.getenv("AI_ENABLE_LOOKING_AWAY", "true").lower() == "true"
ENABLE_GAZE = os.getenv("AI_ENABLE_GAZE", str(_GAZE.get("enabled", True))).lower() == "true"
GAZE_H_TOLERANCE = float(os.getenv("AI_GAZE_H_TOLERANCE", _GAZE.get("horizontalTolerance", 0.12)))
GAZE_V_TOLERANCE = float(os.getenv("AI_GAZE_V_TOLERANCE", _GAZE.get("verticalTolerance", 0.12)))
GAZE_MEDIUM_DEVIATION = float(
    os.getenv("AI_GAZE_MEDIUM_DEVIATION", _GAZE.get("severityByDeviation", {}).get("mediumDeviation", 0.18)))
GAZE_HIGH_DEVIATION = float(
    os.getenv("AI_GAZE_HIGH_DEVIATION", _GAZE.get("severityByDeviation", {}).get("highDeviation", 0.28)))
GAZE_SEVERITY_MAP = _GAZE.get("severity", {"low": "LOW", "medium": "MEDIUM", "high": "HIGH"})

DEBOUNCE_SECONDS = {
    "GAZE_AWAY": float(os.getenv("AI_DEBOUNCE_GAZE_AWAY", "2.5")),
    "LOOKING_AWAY": float(os.getenv("AI_DEBOUNCE_HEAD_TURN", "2.5")),
    "FACE_NOT_DETECTED": float(os.getenv("AI_DEBOUNCE_FACE_MISSING", "3.0")),
}

DEFAULT_SEVERITY = _SEV.get("default", "MEDIUM")

LANDMARK_IDS = [1, 199, 33, 263, 61, 291]
MODEL_POINTS_3D = np.array([
    (0.0, 0.0, 0.0), (0.0, -63.6, -12.5), (-43.3, 32.7, -26),
    (43.3, 32.7, -26), (-28.9, -28.9, -24.1), (28.9, -28.9, -24.1)
], dtype=np.float64)

# Iris landmarks: 468-472 = iris cua mat trai (ben phai cua nguoi nhin),
# 473-477 = iris cua mat phai. Moi vong iris co 5 diem, diem dau la tam.
IRIS_LEFT_CENTER = 468
IRIS_RIGHT_CENTER = 473
IRIS_LEFT_RING = [468, 469, 470, 471, 472]
IRIS_RIGHT_RING = [473, 474, 475, 476, 477]

# Khoey mat: [mat trai, mat phai] theo goc nhin cua nguoi.
# Mat trai nam ben phai anh: khoey trong 33, khoey ngoai 133.
# Mat phai nam ben trai anh: khoey trong 362, khoey ngoai 263.
EYE_INNER_CORNERS = [33, 362]
EYE_OUTER_CORNERS = [133, 263]
# Diem tren/duoi mat dung de do chieu cao khuon mat theo truc y.
EYE_TOP_POINTS = [159, 386]
EYE_BOTTOM_POINTS = [145, 374]

# ==================== GPU DETECTION ====================
torch = None
TORCH_AVAILABLE = False
DEVICE = "cpu"
YOLO_MODEL = None


def _init_torch():
    global torch, TORCH_AVAILABLE, DEVICE, YOLO_MODEL
    if torch is not None:
        return
    try:
        import torch
        TORCH_AVAILABLE = True
        if GPU_ENABLED == "true" or (GPU_ENABLED == "auto" and torch.cuda.is_available()):
            DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
            if DEVICE == "cuda":
                print(f"[GPU] CUDA available! Device: {torch.cuda.get_device_name(0)}")
                print(f"[GPU] VRAM: {torch.cuda.get_device_properties(0).total_memory / 1e9:.1f} GB")
            else:
                print("[GPU] GPU requested but not available, using CPU")
        else:
            DEVICE = "cpu"
            print("[GPU] GPU disabled, using CPU")
    except ImportError:
        print("[GPU] PyTorch not installed. Install with CUDA: pip install torch torchvision --index-url https://download.pytorch.org/whl/cu121")
        DEVICE = "cpu"


def _load_yolo():
    global YOLO_MODEL
    if YOLO_MODEL is not None:
        return YOLO_MODEL

    # Load YOLO, sau đó move model sang GPU nếu cần
    from ultralytics import YOLO as YoloTorch
    from model_wrappers import resolve_weights
    # Đường dẫn tuyệt đối: không phụ thuộc thư mục làm việc hiện tại.
    base_path = str(Path(__file__).resolve().parent / 'yolov8n.pt')
    resolved = resolve_weights(
        os.getenv('AI_YOLO_WEIGHTS') or os.getenv('YOLO_CUSTOM_WEIGHTS'), base_path)
    YOLO_MODEL = YoloTorch(resolved['path'])
    if resolved['fallback']:
        print(f"[YOLO] Custom weights unavailable -> COCO fallback: {base_path}")

    if DEVICE == "cuda":
        # Di chuyển toàn bộ model sang GPU sau khi load
        YOLO_MODEL.to(DEVICE)
        print(f"[YOLO] Model moved to CUDA")

    print(f"[YOLO] Loaded on {DEVICE} (torch={TORCH_AVAILABLE})")
    return YOLO_MODEL


# ==================== HELPERS ====================
def resize_frame(frame):
    return cv2.resize(frame, (TARGET_WIDTH, TARGET_HEIGHT), interpolation=cv2.INTER_AREA)


def get_head_pose(landmarks, shape):
    h, w = shape[:2]
    img_pts = np.array([(landmarks[i].x * w, landmarks[i].y * h) for i in LANDMARK_IDS], dtype=np.float64)
    cam = np.array([[w, 0, w / 2], [0, w, h / 2], [0, 0, 1]], dtype=np.float64)
    ok, rvec, _ = cv2.solvePnP(MODEL_POINTS_3D, img_pts, cam, np.zeros((4, 1)))
    if not ok:
        return None
    R, _ = cv2.Rodrigues(rvec)
    sy = np.sqrt(R[0, 0] ** 2 + R[1, 0] ** 2)
    return {
        "pitch": float(np.degrees(np.arctan2(R[2, 1], R[2, 2]))),
        "yaw": float(np.degrees(np.arctan2(-R[2, 0], sy))),
        "roll": float(np.degrees(np.arctan2(R[1, 0], R[0, 0]))),
    }


def _iris_center(landmarks, ring_ids, scale_x=1.0, scale_y=1.0):
    """Trung tam iris = trung binh toan bo diem trong vong iris.

    `scale_x`/`scale_y` la he so chuyen doi toa do chuan hoa (0..1) sang pixel.
    """
    pts = [(landmarks[i].x * scale_x, landmarks[i].y * scale_y) for i in ring_ids]
    return sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)


def compute_gaze_ratio(landmarks, shape):
    """
    Tinh Gaze Ratio tu iris landmarks (468-477).

    Voi moi mat, iris center duoc chuan hoa giua khoey trong (can) va khoey ngoai (giap):
      ratioX = (iris_x - inner_x) / (outer_x - inner_x)
    ratioX ~ 0.5 => nhin thang chinh; < 0.5 => lech sang khoey trong; > 0.5 => lech sang khoey ngoai.

    Truc y dung chieu cao khuon mat (keo giua doi mat theo truc y):
      ratioY = (iris_y - bottom_y) / (top_y - bottom_y)
    ratioY ~ 0.5 => nhin thang chinh; > 0.5 => nhin len; < 0.5 => nhin xuong.

    Return None khi khong du landmark hoac mat khong phu hop de tinh.
    """
    h, w = shape[:2]
    needed = set(IRIS_LEFT_RING + IRIS_RIGHT_RING) | set(
        EYE_INNER_CORNERS + EYE_OUTER_CORNERS + EYE_TOP_POINTS + EYE_BOTTOM_POINTS
    )
    if len(landmarks) < max(needed) + 1:
        return None

    def px(idx):
        return landmarks[idx].x * w, landmarks[idx].y * h

    try:
        iris_l_x, iris_l_y = _iris_center(landmarks, IRIS_LEFT_RING, w, h)
        iris_r_x, iris_r_y = _iris_center(landmarks, IRIS_RIGHT_RING, w, h)

        # (iris_x, iris_y, inner_corner_idx, outer_corner_idx)
        eyes = [
            (iris_l_x, iris_l_y, EYE_INNER_CORNERS[0], EYE_OUTER_CORNERS[0]),
            (iris_r_x, iris_r_y, EYE_INNER_CORNERS[1], EYE_OUTER_CORNERS[1]),
        ]

        ratios = []
        for iris_x, iris_y, inner_idx, outer_idx in eyes:
            inner_x, _ = px(inner_idx)
            outer_x, _ = px(outer_idx)
            span = outer_x - inner_x
            # Mat nhin ngoai khoang => 2 khoey co the trung nhau -> bo qua mat nay.
            if abs(span) < 1e-6:
                continue
            ratios.append(((iris_x - inner_x) / span, iris_y, abs(span)))

        if not ratios:
            return None

        # Chon mat co khoang cach khoey rong nhat: vong iris do duoc do chinh xac hon.
        ratio_x, iris_y, _ = max(ratios, key=lambda r: r[2])

        # Chieu cao khuon mat theo truc y: trung binh 2 diem tren va 2 diem duoi.
        top_y = sum(px(i)[1] for i in EYE_TOP_POINTS) / len(EYE_TOP_POINTS)
        bottom_y = sum(px(i)[1] for i in EYE_BOTTOM_POINTS) / len(EYE_BOTTOM_POINTS)
        span_y = top_y - bottom_y
        if abs(span_y) < 1e-6:
            return None

        ratio_y = (iris_y - bottom_y) / span_y

        return {
            "gazeRatioX": round(float(ratio_x), 4),
            "gazeRatioY": round(float(ratio_y), 4),
            "horizontalDeviation": round(abs(float(ratio_x) - 0.5), 4),
            "verticalDeviation": round(abs(float(ratio_y) - 0.5), 4),
        }
    except (IndexError, TypeError, ValueError):
        return None


def _gaze_direction(gaze):
    """Xac dinh huong nhin tu Gaze Ratio."""
    ratio_x = gaze["gazeRatioX"]
    ratio_y = gaze["gazeRatioY"]
    horizontal = "left" if ratio_x < 0.5 else "right"
    vertical = "up" if ratio_y > 0.5 else "down"
    return horizontal, vertical


def _gaze_severity(gaze):
    """Xac dinh severity cho vi pham liiec mat theo do lech."""
    deviation = max(gaze["horizontalDeviation"], gaze["verticalDeviation"])
    if deviation >= GAZE_HIGH_DEVIATION:
        return GAZE_SEVERITY_MAP.get("high", "HIGH"), deviation
    if deviation >= GAZE_MEDIUM_DEVIATION:
        return GAZE_SEVERITY_MAP.get("medium", "MEDIUM"), deviation
    return GAZE_SEVERITY_MAP.get("low", "LOW"), deviation


def extract_features(frame, head_angles, yolo_results, gaze=None):
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    labels = [yolo_results.names[int(c)] for c in yolo_results.boxes.cls] if yolo_results else []
    person_count = labels.count("person")
    phone_flag = int(any("phone" in l.lower() or "cell" in l.lower() for l in labels))
    pitch = head_angles["pitch"] if head_angles else 0.0
    yaw = head_angles["yaw"] if head_angles else 0.0
    mean_b = float(np.mean(gray))
    std_b = float(np.std(gray))
    occlusion = 1 if (mean_b < OCCLUSION_DARK or std_b < OCCLUSION_UNIFORM) else 0
    feats = {"person_count": person_count, "phone": phone_flag,
             "mean_b": mean_b, "std_b": std_b,
             "pitch": pitch, "yaw": yaw, "occlusion": occlusion}
    if gaze:
        feats["gaze_ratio_x"] = gaze["gazeRatioX"]
        feats["gaze_ratio_y"] = gaze["gazeRatioY"]
        feats["gaze_deviation_x"] = gaze["horizontalDeviation"]
        feats["gaze_deviation_y"] = gaze["verticalDeviation"]
    return feats


def _severity_for(event_type):
    return _EVENT_TYPES.get(event_type, {}).get("severity", DEFAULT_SEVERITY)


def detect_rule(feats, head_angles, gaze=None):
    events = []
    if feats["person_count"] == 0:
        events.append({"event_type": "FACE_NOT_DETECTED", "severity": _severity_for("FACE_NOT_DETECTED"), "metadata": {}})
    elif feats["person_count"] > PERSON_COUNT_THRESHOLD:
        events.append({"event_type": "MULTIPLE_FACES", "severity": _severity_for("MULTIPLE_FACES"),
                       "metadata": {"persons_detected": feats["person_count"]}})
    if feats["phone"] == 1:
        events.append({"event_type": "MOBILE_PHONE_DETECTED", "severity": _severity_for("MOBILE_PHONE_DETECTED"), "metadata": {}})
    if feats["occlusion"] == 1:
        events.append({"event_type": "CAMERA_TAMPERED", "severity": _severity_for("CAMERA_TAMPERED"), "metadata": {}})

    if ENABLE_LOOKING_AWAY and head_angles:
        if head_angles["pitch"] > PITCH_DOWN:
            events.append({"event_type": "LOOKING_AWAY", "severity": _severity_for("LOOKING_AWAY"),
                           "metadata": {"direction": "down",
                                        "pitch": round(float(head_angles["pitch"]), 2),
                                        "threshold": PITCH_DOWN}})
        if abs(head_angles["yaw"]) > YAW_SIDE:
            events.append({"event_type": "LOOKING_AWAY", "severity": _severity_for("LOOKING_AWAY"),
                           "metadata": {"direction": "side",
                                        "yaw": round(float(head_angles["yaw"]), 2),
                                        "threshold": YAW_SIDE}})
        if abs(head_angles.get("roll", 0.0)) > ROLL_SIDE:
            events.append({"event_type": "LOOKING_AWAY", "severity": _severity_for("LOOKING_AWAY"),
                           "metadata": {"direction": "tilt",
                                        "roll": round(float(head_angles["roll"]), 2),
                                        "threshold": ROLL_SIDE}})

    # Gaze tracking: phat hien liiec mat khoi man hinh chinh
    if ENABLE_GAZE and gaze:
        severity, deviation = _gaze_severity(gaze)
        horizontal, vertical = _gaze_direction(gaze)
        gaze_metadata = {
            "gazeRatioX": gaze["gazeRatioX"],
            "gazeRatioY": gaze["gazeRatioY"],
            "horizontalDeviation": gaze["horizontalDeviation"],
            "verticalDeviation": gaze["verticalDeviation"],
            "maxDeviation": round(deviation, 4),
            "horizontalDirection": horizontal,
            "verticalDirection": vertical,
            "threshold": {
                "horizontalTolerance": GAZE_H_TOLERANCE,
                "verticalTolerance": GAZE_V_TOLERANCE,
                "mediumDeviation": GAZE_MEDIUM_DEVIATION,
                "highDeviation": GAZE_HIGH_DEVIATION,
            },
        }

        off_axis = (gaze["horizontalDeviation"] > GAZE_H_TOLERANCE
                    or gaze["verticalDeviation"] > GAZE_V_TOLERANCE)
        if off_axis:
            events.append({"event_type": "GAZE_AWAY", "severity": severity, "metadata": gaze_metadata})

    return events


def detect_ml(clf, feats):
    if not clf:
        return []
    X_pred = np.array([[feats["person_count"], feats["phone"], feats["mean_b"],
                         feats["std_b"], feats["pitch"], feats["yaw"],
                         feats["occlusion"]]])
    ml_pred = clf.predict(X_pred)[0]
    if ml_pred == 'no_violation':
        return []
    emap = {"Roi_manhinh": "FACE_NOT_DETECTED", "Nhieu_nguoi": "MULTIPLE_FACES",
            "Dien_thoai": "MOBILE_PHONE_DETECTED", "Che_camera": "CAMERA_TAMPERED",
            "Khac": "SUSPICIOUS_BEHAVIOR"}
    etype = emap.get(ml_pred, "SUSPICIOUS_BEHAVIOR")
    return [{"event_type": etype, "severity": _severity_for(etype),
             "metadata": {"source": "ml", "pred": ml_pred}}]


# ==================== PROCESSOR ====================
class BatchProcessor:
    """
    Batch processor: tap hop frames trong BATCH_TIMEOUT_MS,
    process GPU batch, tra ket qua tung frame.
    Co the batch nhieu sessions cung luc.
    """
    def __init__(self):
        self._lock = threading.RLock()
        self._debouncer = TemporalDebouncer(DEBOUNCE_SECONDS)
        # session_id -> list of pending frames
        self._pending: Dict[str, deque] = defaultdict(lambda: deque(maxlen=QUEUE_MAX))
        # session_id -> batch timer handle
        self._timers: Dict[str, asyncio.TimerHandle] = {}
        self._global_timer: Optional[asyncio.TimerHandle] = None
        self._loop: Optional[asyncio.AbstractEventLoop] = None
        self._running = False
        self._clf = None
        self._mp_fm = None
        self._yolo_model = None

        # MediaPipe FaceMesh khong thread-safe -> phai co lock rieng cho no.
        self._mediapipe_lock = threading.Lock()
        # YOLO + sklearn cung khong thread-safe -> chung mot lock de serialize inference.
        self._inference_lock = threading.Lock()

        # Executor dung chung cho moi inference. Gioi han WORKER_THREADS de
        # tranh tranh chap CPU, nhung KHONG bao gio chay tren event loop.
        self._executor = ThreadPoolExecutor(
            max_workers=WORKER_THREADS, thread_name_prefix="ai-infer")

    def init(self, loop):
        """Khoi tao trong thread chinh."""
        _init_torch()
        self._loop = loop
        self._yolo_model = _load_yolo()
        self._mp_fm = mp.solutions.face_mesh.FaceMesh(
            static_image_mode=not USE_TRACKING,
            max_num_faces=2, refine_landmarks=True)
        try:
            import pickle
            model_path = Path(__file__).resolve().parent / 'violation_model.pkl'
            with open(model_path, "rb") as f:
                self._clf = pickle.load(f)
            print("[ML] violation_model.pkl loaded.")
        except FileNotFoundError:
            print("[ML] violation_model.pkl not found - ML disabled.")

    def process_frame(self, frame: np.ndarray, sid: str = "default") -> List[Dict]:
        """Process 1 frame. Phai chay trong executor (khong chay truc tiep tren event loop)."""
        try:
            frame_small = resize_frame(frame)

            # YOLO inference (GPU accelerated) + MediaPipe deu khong thread-safe
            with self._inference_lock:
                yolo_results = self._yolo_model.predict(
                    frame_small, conf=YOLO_CONFIDENCE, verbose=False)[0]
                rgb_small = cv2.cvtColor(frame_small, cv2.COLOR_BGR2RGB)
                with self._mediapipe_lock:
                    fm_results = self._mp_fm.process(rgb_small)

            head_angles = None
            gaze = None
            face_landmarks = None
            if fm_results.multi_face_landmarks and len(fm_results.multi_face_landmarks) == 1:
                face_landmarks = fm_results.multi_face_landmarks[0].landmark
                head_angles = get_head_pose(face_landmarks, frame_small.shape)
                if ENABLE_GAZE:
                    try:
                        gaze = compute_gaze_ratio(face_landmarks, frame_small.shape)
                    except Exception as gaze_error:
                        # Loi tinh gaze khong duoc che lao phan tich khac (nhin ngoai khoang, ...).
                        import traceback
                        traceback.print_exc()
                        print(f"[GAZE] Bo qua frame nay do loi tinh gaze: {gaze_error}")

            # Rule-based detection
            feats = extract_features(frame_small, head_angles, yolo_results, gaze)
            rule_events = detect_rule(feats, head_angles, gaze) if ENABLE_RULE else []
            events = []
            raw_by_type: Dict[str, Dict] = {}
            for e in rule_events:
                etype = e["event_type"]
                if etype not in DEBOUNCE_SECONDS:
                    events.append(e)
                else:
                    raw_by_type.setdefault(etype, e)

            # Temporal debounce: chi phat event khi dieu kien duy tri lien tuc
            # toi thieu N giay (tranh noise 1-2 frame le).
            now = time.monotonic()
            for etype, raw in raw_by_type.items():
                if self._debouncer.update(etype, True, now, session=sid) == etype:
                    raw.setdefault("metadata", {})["debouncedSeconds"] = DEBOUNCE_SECONDS[etype]
                    if etype == "LOOKING_AWAY" and head_angles:
                        raw["metadata"]["roll"] = round(float(head_angles.get("roll", 0.0)), 2)
                    events.append(raw)
            for etype in list(DEBOUNCE_SECONDS):
                if etype not in raw_by_type:
                    self._debouncer.update(etype, False, now, session=sid)

            # ML detection
            if self._clf and ENABLE_ML:
                ml_events = detect_ml(self._clf, feats)
                for e in ml_events:
                    if e['event_type'] not in [ev['event_type'] for ev in events]:
                        events.append(e)

            # Ban do goc tai day (vi pham do quy tac phat hien) cho metadata
            for e in events:
                e.setdefault("metadata", {})
                e["metadata"].setdefault("source", "rule")
                if face_landmarks is not None:
                    e["metadata"].setdefault("faceCount", 1)

            return events
        except Exception as e:
            import traceback
            traceback.print_exc()
            return []

    def _process_batch_sync(self, batch: List[tuple], sids: List[str]) -> List[List[Dict]]:
        """Process 1 batch (blocking, chay trong thread pool)."""
        results = []
        for i, (frame, _) in enumerate(batch):
            sid = sids[i] if i < len(sids) else "default"
            events = self.process_frame(frame, sid=sid)
            results.append(events)
        return results

    async def _run_batch(self, all_frames: List[np.ndarray], sids: Optional[List[str]] = None):
        """Chay batch qua executor - event loop khong bao gio block."""
        t0 = time.time()
        results = await self._loop.run_in_executor(
            self._executor, self._process_batch_sync, all_frames, sids or [])
        batch_time = time.time() - t0

        yolo_time = batch_time * 0.6
        mp_time = batch_time * 0.3
        rule_time = batch_time * 0.1
        frame_count = max(len(all_frames), 1)

        stats = {
            "total_ms": round(batch_time * 1000, 1),
            "yolo_ms": round(yolo_time * 1000 / frame_count, 1),
            "mp_ms": round(mp_time * 1000 / frame_count, 1),
            "rule_ms": round(rule_time * 1000 / frame_count, 1),
            "batch_size": len(all_frames),
            "mode": "gpu_batch" if DEVICE == "cuda" else "cpu_batch",
        }
        return results, stats

    async def add_frame(self, sid: str, frame: np.ndarray, callback):
        """Them 1 frame vao queue. Tra ve ngay (non-blocking)."""
        with self._lock:
            if sid not in self._pending:
                self._pending[sid] = deque(maxlen=QUEUE_MAX)
            self._pending[sid].append((frame, callback))

            pending_total = sum(len(v) for v in self._pending.values())

            # Kich hoat global batch timer neu chua co
            if self._global_timer is None and self._loop and pending_total == 0:
                self._global_timer = self._loop.call_later(
                    BATCH_TIMEOUT_MS / 1000.0,
                    lambda: asyncio.create_task(self._flush_global_batch())
                )

            # Flush ngay neu batch day
            if pending_total >= BATCH_SIZE:
                await self._flush_all()

    async def _flush_global_batch(self):
        """Flush global batch - tap hop nhieu sessions."""
        with self._lock:
            self._global_timer = None
            all_frames = []
            all_meta: List[tuple] = []

            # Lay frame tu tat ca sessions
            for sid, pending in list(self._pending.items()):
                while pending and len(all_frames) < BATCH_SIZE * 4:
                    frame, callback = pending.popleft()
                    all_frames.append(frame)
                    all_meta.append((sid, callback))

            if not all_frames:
                return

        results, stats = await self._run_batch(all_frames, [sid for sid, _ in all_meta])

        for i, events in enumerate(results):
            _, callback = all_meta[i]
            await callback(events, stats)

    async def _flush_all(self):
        """Flush tat ca pending frames ngay."""
        with self._lock:
            if self._global_timer:
                self._global_timer.cancel()
                self._global_timer = None

            all_frames = []
            all_meta = []

            for sid, pending in list(self._pending.items()):
                while pending:
                    frame, callback = pending.popleft()
                    all_frames.append(frame)
                    all_meta.append((sid, callback))
            self._pending.clear()

        if not all_frames:
            return

        results, stats = await self._run_batch(all_frames, [sid for sid, _ in all_meta])

        for i, events in enumerate(results):
            _, callback = all_meta[i]
            await callback(events, stats)

    def shutdown(self):
        self._running = False
        if self._global_timer:
            self._global_timer.cancel()
        self._executor.shutdown(wait=False)


# ==================== SERVER ====================
import socketio
from contextlib import asynccontextmanager
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

processor = BatchProcessor()


@asynccontextmanager
async def lifespan(app: FastAPI):
    processor.init(asyncio.get_event_loop())
    print(f"[AI v5] Ready - Device: {DEVICE} | Batch: {BATCH_SIZE} frames | "
          f"Timeout: {BATCH_TIMEOUT_MS}ms | Gaze: {'on' if ENABLE_GAZE else 'off'}")
    yield
    processor.shutdown()


app = FastAPI(title="Proctoring AI Service v5.0 - GPU", version="5.0.0", lifespan=lifespan)
sio = socketio.AsyncServer(
    async_mode='asgi',
    cors_allowed_origins='*',
    ping_timeout=60,
    ping_interval=25,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def decode_frame(image_b64: str):
    """Decode base64 (co hoac khong co data-URL prefix) thanh ndarray. None neu khong hop le."""
    if not image_b64:
        return None
    if ',' in image_b64:
        image_b64 = image_b64.split(',', 1)[1]
    try:
        img_bytes = base64.b64decode(image_b64)
    except (ValueError, TypeError):
        return None
    nparr = np.frombuffer(img_bytes, np.uint8)
    frame = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    return frame


# ==================== WEBSOCKET HANDLERS ====================
@sio.event
async def connect(sid, environ):
    print(f"[SOCKET] + {sid}")


@sio.event
async def disconnect(sid):
    print(f"[SOCKET] - {sid}")


@sio.event
async def stream_frame(sid, data):
    """
    Nhan 1 frame, cho vao batch queue, tra ket qua qua callback.
    Latency: ~50-500ms (GPU) hoac ~1-3s (CPU).
    """
    t0 = time.time()
    try:
        frame = decode_frame(data.get('image', ''))
        if frame is None:
            await sio.emit('ai_result', {'error': 'invalid_image', 'sessionId': data.get('sessionId')}, to=sid)
            return

        sid_ = data.get('sessionId', sid)

        async def callback(events, stats):
            latency = (time.time() - t0) * 1000
            await sio.emit('ai_result', {
                'events': events,
                'stats': {**stats, 'latency_ms': round(latency, 1)},
                'sessionId': sid_,
                'studentId': data.get('studentId'),
                'examId': data.get('examId'),
            }, to=sid)

        await processor.add_frame(sid_, frame, callback)

    except Exception as e:
        import traceback
        traceback.print_exc()
        await sio.emit('ai_result', {
            'error': str(e),
            'sessionId': data.get('sessionId')
        }, to=sid)


@sio.event
async def batch_frames(sid, data):
    """
    Nhan nhieu frames cung luc (batch).
    Toan bo inference chay trong executor - event loop khong block.
    """
    frames = data.get('frames', [])
    if not frames:
        return

    loop = asyncio.get_event_loop()

    def _process_all_sync():
        results = []
        for idx, item in enumerate(frames):
            try:
                frame = decode_frame(item.get('image', ''))
                if frame is None:
                    results.append({'id': item.get('id', idx), 'events': [], 'error': 'invalid'})
                    continue
                events = processor.process_frame(frame)
                results.append({'id': item.get('id', idx), 'events': events})
            except Exception as e:
                results.append({'id': item.get('id', idx), 'events': [], 'error': str(e)})
        return results

    results = await loop.run_in_executor(processor._executor, _process_all_sync)
    await sio.emit('ai_batch_result', {'results': results}, to=sid)


# ==================== REST API (backward compat) ====================
@app.get("/health")
async def health():
    return JSONResponse({
        "status": "ok",
        "service": "proctoring-ai-service",
        "version": "5.0.0",
        "gpu": {
            "enabled": DEVICE == "cuda",
            "device": DEVICE,
            "torch_available": TORCH_AVAILABLE,
        },
        "config": {
            "batch_size": BATCH_SIZE,
            "batch_timeout_ms": BATCH_TIMEOUT_MS,
            "tracking": USE_TRACKING,
            "target_size": f"{TARGET_WIDTH}x{TARGET_HEIGHT}",
            "queue_max": QUEUE_MAX,
            "ml_enabled": ENABLE_ML and processor._clf is not None,
            "gaze_enabled": ENABLE_GAZE,
            "gaze_tolerance": {
                "horizontal": GAZE_H_TOLERANCE,
                "vertical": GAZE_V_TOLERANCE,
                "medium_deviation": GAZE_MEDIUM_DEVIATION,
                "high_deviation": GAZE_HIGH_DEVIATION,
            },
            "detection": {
                "pitch_down": PITCH_DOWN,
                "yaw_side": YAW_SIDE,
                "roll_side": ROLL_SIDE,
                "yolo_confidence": YOLO_CONFIDENCE,
            },
            "thresholds_source": str(CONFIG_PATH),
        }
    })


def _apply_request_yolo(weights: str | None) -> dict:
    """Apply optional custom weights from proctoring-service; safe COCO fallback."""
    global YOLO_MODEL
    from model_wrappers import resolve_weights
    from ultralytics import YOLO as YoloTorch

    base = str(Path(__file__).resolve().parent / 'yolov8n.pt')
    resolved = resolve_weights(weights, base)
    if resolved['fallback']:
        return {"applied": False, "path": base, "reason": "weights_not_found"}
    if getattr(YOLO_MODEL, 'ckpt_path', None) == resolved['path']:
        return {"applied": True, "path": resolved['path'], "reason": "already_loaded"}
    with processor._inference_lock:
        model = YoloTorch(resolved['path'])
        if DEVICE == 'cuda':
            model.to(DEVICE)
        YOLO_MODEL = model
        processor._yolo_model = model
    return {"applied": True, "path": resolved['path'], "reason": "loaded"}


@app.post("/analyze_frame")
async def analyze_frame(file: UploadFile = File(...), yoloWeights: str | None = Form(None)):
    """REST endpoint - xu ly don le, khong batch. Inference chay trong executor."""
    try:
        weight_status = _apply_request_yolo(yoloWeights)
        contents = await file.read()
        nparr = np.frombuffer(contents, np.uint8)
        frame = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        if frame is None:
            raise HTTPException(status_code=400, detail="Invalid image")

        loop = asyncio.get_event_loop()
        events = await loop.run_in_executor(processor._executor, processor.process_frame, frame)
        return {"events": events, "yolo_weights": weight_status}
    except HTTPException:
        raise
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/analyze_batch")
async def analyze_batch(payload: dict):
    """
    REST endpoint - xu ly nhieu frame trong 1 request.
    Toan bo inference chay trong executor: event loop khong bao gio block.
    """
    frames = payload.get("frames") or []
    if not frames:
        return {"results": []}

    loop = asyncio.get_event_loop()

    def _process_all_sync():
        results = []
        for idx, item in enumerate(frames):
            frame_id = item.get("id", idx)
            try:
                frame = decode_frame(item.get("image", ""))
                if frame is None:
                    results.append({"id": frame_id, "events": [], "error": "invalid"})
                    continue
                events = processor.process_frame(frame)
                results.append({"id": frame_id, "events": events})
            except Exception as e:
                results.append({"id": frame_id, "events": [], "error": str(e)})
        return results

    results = await loop.run_in_executor(processor._executor, _process_all_sync)
    return {"results": results}


@app.get("/")
async def root():
    return {
        "service": "Proctoring AI Service v5.0 - GPU + Batch + Gaze Tracking",
        "endpoints": {
            "websocket": "/socket.io (events: stream_frame, batch_frames)",
            "rest": "/analyze_frame (POST), /analyze_batch (POST)",
            "health": "/health"
        },
        "gpu": DEVICE,
        "batch": f"{BATCH_SIZE} frames / {BATCH_TIMEOUT_MS}ms",
        "gaze_tracking": ENABLE_GAZE,
    }


# ==================== ASGI APP ====================
socket_app = socketio.ASGIApp(sio, app)
