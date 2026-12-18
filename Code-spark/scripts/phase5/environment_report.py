#!/usr/bin/env python3
"""Capture reproducible Phase 5 hardware/library environment."""

from __future__ import annotations

import json
import platform
import subprocess
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "docs/report_pack/06_Datasets_and_Benchmarks/environment_info.json"
VENV = ROOT / "services/proctoring-service/ai-service/.venv/bin/python"


def sh(cmd: list[str]) -> str:
    try:
        return subprocess.run(cmd, capture_output=True, text=True, timeout=20,
                              check=True).stdout.strip()
    except Exception as exc:
        return f"unavailable: {type(exc).__name__}"


def versions() -> dict:
    code = (
        "import importlib, json; "
        "mods=['torch','torchvision','ultralytics','mediapipe','cv2','sklearn','numpy','matplotlib','scipy']; "
        "print(json.dumps({m:getattr(importlib.import_module(m),'__version__','?') for m in mods}))"
    )
    result = json.loads(sh([str(VENV), "-c", code]))
    result["cuda_available"] = sh([str(VENV), "-c", "import torch;print(torch.cuda.is_available())"])
    result["torch_cuda_version"] = sh([str(VENV), "-c", "import torch;print(torch.version.cuda or 'none')"])
    result["lightgbm"] = "not installed (HistGradientBoosting used as allowed fallback)"
    result["pandas"] = "not installed (csv/std lib used)"
    return result


def main() -> None:
    gpu = sh(["nvidia-smi", "--query-gpu=name,memory.total,memory.free,driver_version",
              "--format=csv,noheader,nounits"])
    info = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "phase": 5,
        "baseline": "9f64ee2",
        "os": platform.platform(),
        "python_venv": str(VENV.relative_to(ROOT)),
        "python_version": sh([str(VENV), "--version"]),
        "cpu_cores": sh(["nproc"]),
        "memory": sh(["free", "-h"]).splitlines()[:2],
        "gpu": gpu,
        "libraries": versions(),
        "training_policy": {
            "sequential_jobs_only": True,
            "seed": 42,
            "yolo_batch": 8,
            "yolo_imgsz": 640,
            "classifier_imgsz": 224,
            "hpe_streaming_only": True,
        },
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(info, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(info, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
