#!/usr/bin/env python3
"""Render seven technical SDD diagrams as 300-DPI PNG with Vietnamese labels.

Graphviz/Mermaid binaries are unavailable in this environment, so the same
source specifications are saved as `.dot` files and rendered deterministically
with matplotlib (DejaVu Sans supports full Vietnamese diacritics).
"""

from __future__ import annotations

import json
import textwrap
from pathlib import Path
from typing import Dict, List, Tuple

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch, Circle, Ellipse, Polygon

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "Code-spark/docs/report_pack/03_SDD_Design/diagrams"
SCHEMA = ROOT / "Code-spark/docs/report_pack/06_Datasets_and_Benchmarks/exam_db_schema.json"

matplotlib.rcParams.update({
    "font.family": "DejaVu Sans",
    "axes.unicode_minus": False,
    "font.size": 9,
})

DOT_SOURCES: Dict[str, str] = {
    "01_architecture": """digraph Architecture {
  rankdir=TB; node [shape=box, fontname="DejaVu Sans"];
  "4 tác nhân người dùng" -> "API Gateway :8080";
  "API Gateway :8080" -> "Spring Boot services";
  "API Gateway :8080" -> "Node/Express services";
  "Node/Express services" -> "AI Proctoring (FastAPI :3002)";
  "AI Proctoring (FastAPI :3002)" -> "Kafka :9092";
  "Node/Express services" -> "PostgreSQL :5433";
  "Spring Boot services" -> "PostgreSQL :5433";
  "Spring Boot services" -> "Redis :6379";
  "Node/Express services" -> "Ganache :7545 (ExamRecord.sol)";
}""",
    "02_use_case_4_actors": """digraph UseCase {
  left-to-right;
  actor [shape=plaintext]; usecase [shape=ellipse];
  "Quản trị viên" [shape=plaintext]; "Giảng viên" [shape=plaintext];
  "Giám thị" [shape=plaintext]; "Thí sinh" [shape=plaintext];
  "Quản trị viên" -> "Quản lý người dùng";
  "Quản trị viên" -> "Cấu hình hệ thống";
  "Giảng viên" -> "Quản lý đề thi";
  "Giảng viên" -> "Xem answer-overlap";
  "Giám thị" -> "Giám sát phiên thi";
  "Giám thị" -> "Xử lý vi phạm";
  "Thí sinh" -> "Làm bài thi";
  "Thí sinh" -> "Xác thực blockchain";
}""",
    "03_erd_real_schema": """digraph ERD {
  rankdir=LR; node [shape=record, fontname="DejaVu Sans"];
  exams; questions; question_options; exam_questions;
  quiz_submissions; answers; exam_sessions; proctoring_events;
  media_captures; exam_blockchain_records; exam_session_shuffles;
  exam_blueprints; exam_blueprint_items;
  question_options -> questions [label="FK question_id"];
  exam_questions -> exams [label="FK exam_id"];
  exam_questions -> questions [label="FK question_id"];
  answers -> quiz_submissions [label="FK submission_id"];
  exam_sessions -> exams [label="FK exam_id"];
  exam_sessions -> quiz_submissions [label="FK submission_id"];
  proctoring_events -> exam_sessions [label="FK session_id"];
  media_captures -> exam_sessions [label="FK session_id"];
}""",
    "04_seq_exam_blockchain": """sequenceDiagram
  participant SV as Thí sinh
  participant GW as Gateway
  participant API as online-exam-service
  participant DB as PostgreSQL exam_db
  participant BC as BlockchainService
  participant GAN as Ganache ExamRecord.sol
  SV->>GW: POST /submissions/:id/submit
  GW->>API: rewrite /api/exam -> /api
  API->>DB: lưu answers, cập nhật quiz_submissions.score
  API->>BC: recordExamResultOnChain()
  BC->>BC: SHA-256(student|exam|title|score|...)
  BC->>GAN: startExamSession / completeExamSession
  GAN-->>BC: txHash, sessionId
  BC->>DB: INSERT exam_blockchain_records
  SV->>API: GET /submissions/:id/blockchain
  API->>GAN: getSessionResultHash (keccak256)
  GAN-->>SV: verified=true/false""",
    "05_seq_ai_proctoring_screen": """sequenceDiagram
  participant SV as Trình duyệt thí sinh
  participant PR as proctoring-service
  participant AI as ai-service (FastAPI)
  participant DB as exam_db
  participant AD as Giao diện giám thị
  SV->>SV: getDisplayMedia({displaySurface:'monitor'})
  loop mỗi 5 giây
    SV->>PR: POST /sessions/:id/screenshots (JPEG nén)
    SV->>PR: WebSocket frame camera
  end
  PR->>AI: phân tích khung hình
  AI->>AI: solvePnP(yaw,pitch,roll)
  AI->>AI: TemporalDebouncer 2.5s / 3.0s
  AI-->>PR: vi phạm hợp lệ
  PR->>DB: INSERT proctoring_events
  SV->>PR: SCREEN_SHARE_STOPPED
  PR-->>AD: WebSocket sự kiện
  AD->>AD: Banner cảnh báo giám thị""",
    "06_algo_bloom_shuffle": """flowchart TD
  A[Đọc exam_blueprints / exam_blueprint_items] --> B[Lọc ngân hàng questions theo cognitive_level]
  B --> C{Đủ số câu theo mức Bloom?}
  C -- Không --> D[Giảm difficulty_min / tăng difficulty_max]
  D --> B
  C -- Có --> E[Chọn question_count theo từng mức]
  E --> F[Tạo seed ngẫu nhiên theo submission]
  F --> G[Trộn câu hỏi và phương án]
  G --> H[Lưu exam_session_shuffles]
  H --> I[Hiển thị đề đã trộn cho thí sinh]""",
    "07_algo_headpose_collusion": """flowchart LR
  A[Landmarks MediaPipe] --> B[solvePnP 3D yaw/pitch/roll]
  B --> C{ngưỡng 30/25/25 độ?}
  C -- Có --> D[TemporalDebouncer 2.5s/3.0s]
  D --> E[proctoring_events]
  F[quiz_submissions + answers] --> G[Ước lượng năng lực thí sinh]
  G --> H[Z-score đáp án sai trùng nhau]
  H --> I[Xếp hạng cặp theo suspicionScore]
  I --> J[GET /analytics/answer-overlap]""",
}


def fig(name: str, size: Tuple[float, float] = (16, 10)):
    f, ax = plt.subplots(figsize=size)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis("off")
    f.subplots_adjust(left=0.01, right=0.99, top=0.96, bottom=0.03)
    return f, ax


def wrap(text: str, width: int = 26) -> str:
    return "\n".join(textwrap.wrap(text, width=width, break_long_words=False))


def box(ax, x, y, w, h, text, color="#DBEAFE", edge="#1E40AF", fs=8.5, bold=False):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.6",
                                facecolor=color, edgecolor=edge, lw=1.2))
    ax.text(x + w / 2, y + h / 2, wrap(text, max(12, int(w / 1.8))),
            ha="center", va="center", fontsize=fs,
            fontweight="bold" if bold else "normal")


def arrow(ax, x1, y1, x2, y2, label="", color="#334155", fs=7.5, rad=0.0):
    ax.add_patch(FancyArrowPatch((x1, y1), (x2, y2), arrowstyle="-|>",
                                 mutation_scale=11, lw=1.1, color=color,
                                 connectionstyle=f"arc3,rad={rad}"))
    if label:
        ax.text((x1 + x2) / 2, (y1 + y2) / 2 + 1.2, label,
                ha="center", va="bottom", fontsize=fs, color=color)


def title(ax, text, subtitle=""):
    ax.text(50, 98, text, ha="center", va="top", fontsize=15, fontweight="bold")
    if subtitle:
        ax.text(50, 94, subtitle, ha="center", va="top", fontsize=9, color="#475569")


def actor(ax, x, y, label):
    ax.add_patch(Circle((x, y + 5.5), 1.7, fill=False, lw=1.5, color="#1E293B"))
    ax.plot([x, x], [y + 3.8, y - 1.5], color="#1E293B", lw=1.5)
    ax.plot([x - 2.2, x + 2.2], [y + 1.8, y + 1.8], color="#1E293B", lw=1.5)
    ax.plot([x, x - 2], [y - 1.5, y - 4], color="#1E293B", lw=1.5)
    ax.plot([x, x + 2], [y - 1.5, y - 4], color="#1E293B", lw=1.5)
    ax.text(x, y - 6.5, label, ha="center", va="top", fontsize=8.5, fontweight="bold")


def save(f, name):
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f"{name}.dot").write_text(DOT_SOURCES[name] + "\n", encoding="utf-8")
    f.savefig(OUT / f"{name}.png", dpi=300, bbox_inches="tight", facecolor="white")
    plt.close(f)
    print("saved", name)


def diagram_architecture():
    f, ax = fig("01_architecture", (17, 11))
    title(ax, "Kiến trúc tổng thể IOES",
          "4 tác nhân người dùng → Gateway → dịch vụ lõi → AI/Giám thị → hạ tầng dữ liệu → Blockchain")
    actors = ["Quản trị viên", "Giảng viên", "Giám thị", "Thí sinh"]
    for i, label in enumerate(actors):
        box(ax, 5 + i * 24, 84, 20, 6, label, "#E0F2FE", fs=9, bold=True)
        arrow(ax, 15 + i * 24, 84, 50, 76, rad=0.0)
    box(ax, 30, 68, 40, 8, "API Gateway :8080\nJWT · RBAC · định tuyến", "#FEF3C7", bold=True)
    services = [
        ("Spring Boot\nIdentity :9000", "#DBEAFE"), ("Spring Boot\nExam :9005", "#DBEAFE"),
        ("Spring Boot\nAnalytics :9036", "#DBEAFE"), ("Node/Express\nOnline Exam :9004", "#DCFCE7"),
        ("Node/Express\nProctoring :8082", "#DCFCE7"), ("Node/Express\nOrganization :8008", "#DCFCE7"),
    ]
    for i, (label, color) in enumerate(services):
        x = 3 + i * 16.5
        box(ax, x, 52, 15, 9, label, color, fs=8)
        arrow(ax, 50, 68, x + 7.5, 61)
    box(ax, 4, 36, 29, 9, "AI Proctoring (Python FastAPI :3002)\nsolvePnP · TemporalDebouncer", "#FCE7F3")
    box(ax, 36, 36, 29, 9, "Screen Capture\nscreenShareManager · JPEG 5s", "#FCE7F3")
    box(ax, 68, 36, 29, 9, "Kafka :9092\nproctoring-events · exam.passed", "#FFEDD5")
    arrow(ax, 62, 52, 18, 45)
    arrow(ax, 72, 52, 50, 45)
    arrow(ax, 82, 52, 82, 45)
    infra = [
        ("PostgreSQL :5433\nexam_db · identity_db · course_db", "#E2E8F0"),
        ("Redis :6379\nphiên · cache", "#E2E8F0"),
        ("Ganache :7545\nExamRecord.sol (keccak256)", "#E2E8F0"),
    ]
    for i, (label, color) in enumerate(infra):
        x = 5 + i * 32
        box(ax, x, 15, 27, 10, label, color, fs=8.5, bold=(i == 2))
        arrow(ax, x + 13, 36, x + 13, 25)
    ax.text(50, 7, "AI Proctoring & Blockchain là phân hệ nội bộ <<system>> — không phải Actor người dùng",
            ha="center", fontsize=8.5, color="#B91C1C")
    save(f, "01_architecture")


def diagram_use_case():
    f, ax = fig("02_use_case_4_actors", (17, 11))
    title(ax, "Sơ đồ Use Case — chuẩn 4 Actor", "Chỉ 4 tác nhân người dùng; AI Proctoring/Blockchain nằm trong hệ thống")
    ax.add_patch(FancyBboxPatch((22, 6), 75, 82, boxstyle="round,pad=1.2",
                                facecolor="#F8FAFC", edgecolor="#334155", lw=1.5))
    ax.text(59.5, 85, "Hệ thống IOES <<system>>", ha="center", fontsize=10, fontweight="bold")
    actor_y = [76, 57, 38, 19]
    actor_names = ["Quản trị viên\n(Admin)", "Giảng viên\n(Instructor)", "Giám thị\n(Proctor)", "Thí sinh\n(Student)"]
    for y, name in zip(actor_y, actor_names):
        actor(ax, 8, y, name)
    cases = [
        (27, 74, "Quản lý người dùng"), (49, 74, "Phân quyền RBAC"), (71, 74, "Cấu hình hệ thống"),
        (27, 55, "Quản lý đề thi"), (49, 55, "Xem kết quả"), (71, 55, "Phân tích answer-overlap"),
        (27, 36, "Danh sách phiên thi"), (49, 36, "Modal webcam/snapshot"), (71, 36, "Xử lý vi phạm"),
        (27, 17, "Đăng nhập"), (49, 17, "Pre-check camera/màn hình"), (71, 17, "Làm bài & nộp bài"),
    ]
    for x, y, label in cases:
        ax.add_patch(Ellipse((x + 8, y), 16, 7, facecolor="#DBEAFE", edgecolor="#1E40AF", lw=1.1))
        ax.text(x + 8, y, wrap(label, 18), ha="center", va="center", fontsize=8)
    # Explicit actor → use-case links (all 4 actors, primary cases)
    for ay, y_case in zip(actor_y, [74, 55, 36, 17]):
        for tx in (27, 49, 71):
            arrow(ax, 12, ay + 2, tx + 2, y_case + 1.5, color="#64748B", rad=0.04)
    ax.text(59.5, 8, "Xuất Excel/PDF, đối soát blockchain là tính năng trong các Use Case tương ứng",
            ha="center", fontsize=8, color="#475569")
    save(f, "02_use_case_4_actors")


def diagram_erd():
    schema = json.loads(SCHEMA.read_text(encoding="utf-8"))
    core = {t["name"]: t for t in schema["tables"] if t["core"]}
    order = [
        "exams", "questions", "question_options", "exam_questions",
        "quiz_submissions", "answers", "exam_sessions", "proctoring_events",
        "media_captures", "exam_blockchain_records", "exam_session_shuffles",
        "exam_blueprints", "exam_blueprint_items", "exam_results",
        "exam_tags", "question_tags",
    ]
    f, ax = fig("03_erd_real_schema", (19, 14))
    title(ax, "ERD — trích xuất trực tiếp từ exam_db thật",
          f"{schema['table_count']} bảng trong schema; {len(order)} bảng lõi hiển thị; PK/FK lấy từ pg_constraint")
    pos: Dict[str, Tuple[float, float]] = {}
    for i, name in enumerate(order):
        col, row = i % 4, i // 4
        x, y = 4 + col * 24, 80 - row * 18
        pos[name] = (x, y)
        cols = core[name]["columns"][:5]
        pk = set(core[name]["primary_key"])
        labels = "\n".join(("[PK] " if c["name"] in pk else "     ") + c["name"] + " : " + c["type"].replace("character varying", "varchar")[:20] for c in cols)
        box(ax, x, y - 12, 20, 12, f"{name}\n{labels}", "#F1F5F9", fs=6.2)
    fk_edges = [
        ("question_options", "questions", "FK question_id"),
        ("exam_questions", "exams", "FK exam_id"),
        ("exam_questions", "questions", "FK question_id"),
        ("answers", "quiz_submissions", "FK submission_id"),
        ("exam_sessions", "exams", "FK exam_id"),
        ("exam_sessions", "quiz_submissions", "FK submission_id"),
        ("proctoring_events", "exam_sessions", "FK session_id"),
        ("media_captures", "exam_sessions", "FK session_id"),
        ("exam_blueprints", "exams", "FK exam_id"),
        ("exam_blueprint_items", "exam_blueprints", "FK blueprint_id"),
        ("exam_tags", "exams", "FK exam_id"),
        ("question_tags", "questions", "FK question_id"),
    ]
    for src, dst, label in fk_edges:
        if src not in pos or dst not in pos:
            continue
        x1, y1 = pos[src]
        x2, y2 = pos[dst]
        arrow(ax, x1 + 10, y1 - 12 if y1 > y2 else y1, x2 + 10, y2 if y1 > y2 else y2 - 12,
              label, color="#2563EB", fs=5.8, rad=0.08)
    ax.text(50, 1.5, "[PK] = khóa chính; mũi tên = khóa ngoại thật. Người dùng nằm ở identity_db (liên kết qua JWT/PK, không có FK khác DB).",
            ha="center", fontsize=7.5, color="#475569")
    save(f, "03_erd_real_schema")


def sequence(ax, participants: List[str], messages: List[Tuple[int, int, str, str]], title_text: str, subtitle: str):
    title(ax, title_text, subtitle)
    xs = [8 + i * (84 / (len(participants) - 1)) for i in range(len(participants))]
    for x, name in zip(xs, participants):
        box(ax, x - 7, 86, 14, 6, name, "#DBEAFE", fs=8.5, bold=True)
        ax.plot([x, x], [86, 8], ls="--", lw=0.9, color="#94A3B8")
        box(ax, x - 4, 6, 8, 3, name.split("\n")[0], "#F1F5F9", fs=7)
    y = 80
    for src, dst, label, style in messages:
        x1, x2 = xs[src], xs[dst]
        y -= 5.6
        arrow(ax, x1, y, x2, y, label, color="#1D4ED8" if style == "call" else "#047857",
              fs=7.2, rad=0.0 if src < dst else 0.12)


def diagram_seq_exam():
    f, ax = fig("04_seq_exam_blockchain", (18, 12))
    sequence(ax,
             ["Thí sinh\n(Student)", "API Gateway\n:8080", "online-exam-service\n:9004", "PostgreSQL\nexam_db", "BlockchainService", "Ganache\nExamRecord.sol"],
             [
                 (0, 1, "POST /submissions/:id/submit", "call"),
                 (1, 2, "RewritePath /api/exam → /api", "call"),
                 (2, 3, "INSERT answers · UPDATE quiz_submissions.score", "call"),
                 (2, 4, "recordExamResultOnChain(score, violations)", "call"),
                 (4, 4, "SHA-256(student|exam|title|score|...)", "return"),
                 (4, 5, "startExamSession · completeExamSession", "call"),
                 (5, 4, "txHash · sessionId", "return"),
                 (4, 3, "INSERT exam_blockchain_records", "call"),
                 (0, 2, "GET /submissions/:id/blockchain", "call"),
                 (2, 5, "getSessionResultHash → keccak256", "call"),
                 (2, 0, "verified=true / false + checks[]", "return"),
             ],
             "Sequence — Nộp bài → Chấm điểm → Băm → Ghi/Đối soát Blockchain",
             "Contract thật: ExamRecord.sol (Solidity ^0.8.20); off-chain SHA-256, on-chain keccak256(abi.encodePacked(...))")
    save(f, "04_seq_exam_blockchain")


def diagram_seq_ai():
    f, ax = fig("05_seq_ai_proctoring_screen", (18, 12))
    sequence(ax,
             ["Trình duyệt\nthí sinh", "proctoring-service\n:8082 (WebSocket)", "ai-service\nFastAPI :3002", "PostgreSQL\nexam_db", "Giao diện\nGiám thị"],
             [
                 (0, 0, "getDisplayMedia({displaySurface:'monitor'})", "return"),
                 (0, 1, "loop 5s: POST /sessions/:id/screenshots (JPEG nén)", "call"),
                 (0, 1, "WebSocket frame camera", "call"),
                 (1, 2, "POST /analyze → landmarks", "call"),
                 (2, 2, "solvePnP(yaw, pitch, roll)", "return"),
                 (2, 2, "TemporalDebouncer 2.5s/3.0s", "return"),
                 (2, 1, "vi phạm hợp lệ (giả tự động bị triệt tiêu)", "return"),
                 (1, 3, "INSERT proctoring_events / media_captures", "call"),
                 (0, 1, "SCREEN_SHARE_STOPPED (track ended)", "call"),
                 (1, 4, "WebSocket event → banner cảnh báo giám thị", "return"),
             ],
             "Sequence — Giám sát Camera & Toàn màn hình → Banner Giám thị",
             "AI Proctoring là phân hệ nội bộ <<system>>; 4 Actor người dùng gồm Thí sinh và Giám thị")
    save(f, "05_seq_ai_proctoring_screen")


def flowchart(ax, nodes, edges, title_text, subtitle):
    title(ax, title_text, subtitle)
    pos = {}
    for key, (x, y, w, h, text, color) in nodes.items():
        pos[key] = (x, y, w, h)
        box(ax, x, y, w, h, text, color, fs=8)
    for src, dst, label in edges:
        sx, sy, sw, sh = pos[src]
        dx, dy, dw, dh = pos[dst]
        start = (sx + sw / 2, sy) if dy < sy else (sx + sw / 2, sy + sh)
        end = (dx + dw / 2, dy + dh) if dy < sy else (dx + dw / 2, dy)
        arrow(ax, start[0], start[1], end[0], end[1], label, fs=7)


def diagram_bloom():
    f, ax = fig("06_algo_bloom_shuffle", (15, 12))
    nodes = {
        "a": (35, 82, 30, 8, "Đọc exam_blueprints + exam_blueprint_items", "#DBEAFE"),
        "b": (35, 68, 30, 8, "Lọc questions theo cognitive_level (Bloom)", "#DBEAFE"),
        "c": (35, 54, 30, 8, "Kiểm tra đủ question_count cho từng mức", "#FEF3C7"),
        "d": (4, 54, 22, 8, "Chưa đủ → nới difficulty_min/max", "#FEE2E2"),
        "e": (35, 40, 30, 8, "Chọn câu theo mức độ + difficulty", "#DBEAFE"),
        "f": (35, 26, 30, 8, "Tạo seed theo submission → trộn câu & phương án", "#DCFCE7"),
        "g": (35, 12, 30, 8, "Lưu exam_session_shuffles → hiển thị đề", "#DCFCE7"),
    }
    edges = [("a", "b", ""), ("b", "c", ""), ("c", "d", "Không"),
             ("d", "b", "thử lại"), ("c", "e", "Có"), ("e", "f", ""), ("f", "g", "")]
    flowchart(ax, nodes, edges, "Thuật toán trộn đề theo mức độ nhận thức Bloom",
              "Dữ liệu thật: exam_blueprints · exam_blueprint_items · questions · exam_session_shuffles")
    save(f, "06_algo_bloom_shuffle")


def diagram_headpose_collusion():
    f, ax = fig("07_algo_headpose_collusion", (17, 11))
    title(ax, "Head Pose 3D + Temporal Debounce & Ability-Conditioned Wrong-Answer Z-score",
          "Hai luồng phân tích độc lập: giám thị camera (trái) và phát hiện gian lận trùng đáp án (phải)")
    left = {
        "a": (3, 74, 26, 8, "Landmarks MediaPipe từ khung hình", "#FCE7F3"),
        "b": (3, 60, 26, 8, "solvePnP → yaw/pitch/roll", "#FCE7F3"),
        "c": (3, 46, 26, 8, "Ngưỡng 30°/25°/25° + Debounce 2.5s/3.0s", "#FEF3C7"),
        "d": (3, 32, 26, 8, "proctoring_events (sự kiện thật)", "#DCFCE7"),
        "e": (3, 18, 26, 8, "Cảnh báo Giám thị qua WebSocket", "#DCFCE7"),
    }
    right = {
        "f": (56, 74, 30, 8, "quiz_submissions + answers", "#DBEAFE"),
        "g": (56, 60, 30, 8, "Ước lượng năng lực từ độ khó câu", "#DBEAFE"),
        "h": (56, 46, 30, 8, "Z-score đáp án sai trùng nhau", "#DBEAFE"),
        "i": (56, 32, 30, 8, "suspicionScore + xếp hạng cặp", "#FEF3C7"),
        "j": (56, 18, 30, 8, "GET /analytics/answer-overlap", "#DCFCE7"),
    }
    for nodes in (left, right):
        for key, (x, y, w, h, text, color) in nodes.items():
            box(ax, x, y, w, h, text, color, fs=8)
    for chain in (["a", "b", "c", "d", "e"], ["f", "g", "h", "i", "j"]):
        for s, d in zip(chain, chain[1:]):
            sx, sy, sw, sh, _, _ = (left if s in left else right)[s]
            dx, dy, dw, dh, _, _ = (left if d in left else right)[d]
            arrow(ax, sx + sw / 2, sy, dx + dw / 2, dy + dh, "")
    ax.text(50, 6, "AUC 0.9876 · P@12/R@12 = 0.75; gaze đơn lẻ ROC-AUC 0.5182 → cần kết hợp tín hiệu",
            ha="center", fontsize=8.5, color="#475569")
    save(f, "07_algo_headpose_collusion")


def main() -> None:
    diagram_architecture()
    diagram_use_case()
    diagram_erd()
    diagram_seq_exam()
    diagram_seq_ai()
    diagram_bloom()
    diagram_headpose_collusion()
    print(f"Generated 7 diagram sources+PNG in {OUT}")


if __name__ == "__main__":
    main()
