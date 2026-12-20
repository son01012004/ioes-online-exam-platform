#!/usr/bin/env python3
"""
Seed bộ tài khoản demo cho buổi bảo vệ đồ án (4 actor).

Tạo trong identity_db:
  - Role PROCTOR (mới) với quyền giám sát, cảnh báo, kết thúc phiên thi
  - 5 tài khoản mẫu chuyên nghiệp (không dùng tên kiểu test/audit):
      1. Quản trị viên (ADMIN)
      2. Giảng viên     (TEACHER)
      3. Giám thị       (PROCTOR)
      4. Sinh viên      (USER) - Nguyễn Minh Anh
      5. Sinh viên      (USER) - Trần Thị Bích Ngọc

Mật khẩu của cả 5 tài khoản: Demo@2026

Script idempotent: chạy lại nhiều lần vẫn cho cùng kết quả.

Cách dùng:
    python3 Code-spark/scripts/seed_demo_accounts.py
"""

import os
import subprocess
import sys
import uuid

try:
    import bcrypt
except ImportError:
    sys.exit("Thiếu thư viện bcrypt. Cài bằng: pip install bcrypt")

PG_CONTAINER = os.environ.get("PG_CONTAINER", "postgres-db")
PG_USER = os.environ.get("PG_USER", "postgres")
PG_PASSWORD = os.environ.get("PG_PASSWORD", "password")
PG_DATABASE = os.environ.get("PG_DATABASE", "identity_db")
EXAM_DB = os.environ.get("EXAM_DB", "exam_db")
DEMO_EXAM_ID = os.environ.get("DEMO_EXAM_ID", "f7e08502-7be2-4d48-b8dd-348b8ecf685d")

DEMO_PASSWORD = "Demo@2026"

# (username, email, first_name, last_name, role, phone)
DEMO_USERS = [
    ("trần.quang.minh", "minhtq.admin@codespark.com", "Quang Minh", "Trần", "ADMIN", "0901000001"),
    ("lê.thị.hồng.nhung", "hongnhung.gv@codespark.com", "Hồng Nhung", "Lê", "TEACHER", "0901000002"),
    ("phạm.an.hùng", "anhung.giamthi@codespark.com", "An Hùng", "Phạm", "PROCTOR", "0901000003"),
    ("nguyễn.minh.anh", "minhanh.sv@codespark.com", "Minh Anh", "Nguyễn", "USER", "0901000004"),
    ("trần.thị.bích.ngọc", "bichngoc.sv@codespark.com", "Bích Ngọc", "Trần", "USER", "0901000005"),
]

# Quyền cấp cho role PROCTOR
PROCTOR_PERMISSIONS = [
    "proctoring:events:read",
    "PROCTORING_SESSION_TERMINATE",
    "PROCTORING_SESSION_WARNING",
    "feProctoringMgmt",
]


def psql(sql: str, database: str | None = None) -> str:
    """Chạy SQL trong container postgres và trả về stdout."""
    result = subprocess.run(
        [
            "docker", "exec", "-i", PG_CONTAINER,
            "psql", "-U", PG_USER, "-d", database or PG_DATABASE,
            "-v", "ON_ERROR_STOP=1", "-tAc", sql,
        ],
        capture_output=True,
        text=True,
    )
    if result.returncode != 0:
        raise RuntimeError(f"psql lỗi: {result.stderr.strip()}")
    return result.stdout.strip()


def seed_exam_session_state() -> None:
    """Đảm bảo có đề thi và bản ghi phiên thi hợp lệ cho luồng demo."""
    exam_exists = psql(f"SELECT 1 FROM exams WHERE id = '{DEMO_EXAM_ID}'", EXAM_DB)
    if not exam_exists:
        psql(
            "INSERT INTO exams (id, title, description, status, start_at, end_at, "
            "duration_minutes, max_attempts, pass_score, total_questions, created_at, updated_at) "
            f"VALUES ('{DEMO_EXAM_ID}', 'Đề thi demo IOES', 'Đề thi phục vụ buổi bảo vệ', "
            "'PUBLISHED', NOW() - INTERVAL '1 day', NOW() + INTERVAL '30 days', "
            "30, 5, 50, 2, NOW(), NOW())",
            EXAM_DB,
        )
        print("✓ Tạo đề thi demo")

    student_id = psql(
        "SELECT id FROM users WHERE username = 'nguyễn.minh.anh'"
    )
    if not student_id:
        print("• Bỏ qua seed phiên thi: chưa có tài khoản thí sinh demo")
        return

    sessions = psql(
        f"SELECT COUNT(*) FROM exam_sessions WHERE exam_id = '{DEMO_EXAM_ID}' AND user_id = '{student_id}'",
        EXAM_DB,
    )
    if sessions and int(sessions) > 0:
        print("• Phiên thi demo đã tồn tại")
        return

    session_id = str(uuid.uuid4())
    psql(
        "INSERT INTO exam_sessions (id, exam_id, user_id, status, start_time, created_at, updated_at, "
        "violation_threshold_count, high_severity_violation_count, grace_period_minutes, is_auto_closed) "
        f"VALUES ('{session_id}', '{DEMO_EXAM_ID}', '{student_id}', 'ACTIVE', NOW(), NOW(), NOW(), "
        "5, 3, 5, false)",
        EXAM_DB,
    )
    print("✓ Tạo phiên thi demo (exam_sessions)")

    existing_submission = psql(
        f"SELECT id FROM quiz_submissions WHERE quiz_id = '{DEMO_EXAM_ID}' AND student_id = '{student_id}' LIMIT 1",
        EXAM_DB,
    )
    submission_id = existing_submission or str(uuid.uuid4())
    if not existing_submission:
        psql(
            "INSERT INTO quiz_submissions (id, quiz_id, student_id, started_at, is_final, answers, "
            "correct_answers, wrong_answers, total_questions, score, user_agent, ip_address, version) "
            f"VALUES ('{submission_id}', '{DEMO_EXAM_ID}', '{student_id}', NOW(), false, '[]', "
            "0, 0, 0, 0, 'demo-seed', '127.0.0.1', 0)",
            EXAM_DB,
        )
        print("✓ Tạo bài nộp demo (quiz_submissions)")

    psql(
        f"UPDATE exam_sessions SET submission_id = '{submission_id}' WHERE id = '{session_id}'",
        EXAM_DB,
    )


def main() -> None:
    password_hash = bcrypt.hashpw(
        DEMO_PASSWORD.encode("utf-8"), bcrypt.gensalt(rounds=10)
    ).decode("utf-8")

    # --- Role PROCTOR ---
    role_id = psql(
        "SELECT id FROM roles WHERE name = 'PROCTOR'"
    )
    if not role_id:
        role_id = str(uuid.uuid4())
        psql(
            "INSERT INTO roles (id, name, description) VALUES "
            f"('{role_id}', 'PROCTOR', 'Giám thị - giám sát và cảnh báo trong kỳ thi')"
        )
        print("✓ Tạo role PROCTOR")
    else:
        print("• Role PROCTOR đã tồn tại")

    # Gán quyền cho PROCTOR
    for permission_name in PROCTOR_PERMISSIONS:
        permission_id = psql(
            f"SELECT id FROM permissions WHERE name = '{permission_name}'"
        )
        if not permission_id:
            continue
        already = psql(
            f"SELECT COUNT(*) FROM role_permissions "
            f"WHERE role_id = '{role_id}' AND permission_id = '{permission_id}'"
        )
        if already == "0":
            psql(
                "INSERT INTO role_permissions (id, role_id, permission_id) VALUES "
                f"('{uuid.uuid4()}', '{role_id}', '{permission_id}')"
            )
    print("✓ Đã gán quyền giám sát cho role PROCTOR")

    # --- 5 tài khoản demo ---
    for username, email, first_name, last_name, role_name, phone in DEMO_USERS:
        role_id_for_user = psql(f"SELECT id FROM roles WHERE name = '{role_name}'")
        if not role_id_for_user:
            sys.exit(f"Thiếu role {role_name} — hãy chạy identity-service ít nhất một lần để seed role.")

        existing = psql(f"SELECT id FROM users WHERE username = '{username}'")
        if existing:
            user_id = existing
            psql(
                "UPDATE users SET email = '{}', first_name = '{}', last_name = '{}', "
                "password_hash = '{}', phone_number = '{}', status = 'ACTIVE', "
                "is_enabled = true WHERE id = '{}'".format(
                    email, first_name, last_name, password_hash.replace("'", "''"),
                    phone, user_id,
                )
            )
            print(f"• Cập nhật tài khoản {username} ({role_name})")
        else:
            user_id = str(uuid.uuid4())
            psql(
                "INSERT INTO users (id, email, first_name, last_name, password_hash, "
                "phone_number, username, status, is_enabled, is_email_verified, "
                "provider, created_at, updated_at, is_account_non_expired, "
                "is_account_non_locked, is_credentials_non_expired) VALUES "
                "('{}', '{}', '{}', '{}', '{}', '{}', '{}', 'ACTIVE', true, true, "
                "'LOCAL', NOW(), NOW(), true, true, true)".format(
                    user_id, email, first_name, last_name,
                    password_hash.replace("'", "''"), phone, username,
                )
            )
            print(f"✓ Tạo tài khoản {username} ({role_name})")

        has_role = psql(
            f"SELECT COUNT(*) FROM user_roles "
            f"WHERE user_id = '{user_id}' AND role_id = '{role_id_for_user}'"
        )
        if has_role == "0":
            psql(
                "INSERT INTO user_roles (id, user_id, role_id) VALUES "
                f"('{uuid.uuid4()}', '{user_id}', '{role_id_for_user}')"
            )

    seed_exam_session_state()

    print()
    print("=" * 62)
    print("BỘ TÀI KHOẢN DEMO (mật khẩu chung: %s)" % DEMO_PASSWORD)
    print("=" * 62)
    for username, email, first_name, last_name, role_name, _ in DEMO_USERS:
        print(f"  {role_name:<8} {email:<36} {first_name} {last_name}")
    print("=" * 62)


if __name__ == "__main__":
    main()
