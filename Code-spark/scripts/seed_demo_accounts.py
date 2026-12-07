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


def psql(sql: str) -> str:
    """Chạy SQL trong container postgres và trả về stdout."""
    result = subprocess.run(
        [
            "docker", "exec", "-i", PG_CONTAINER,
            "psql", "-U", PG_USER, "-d", PG_DATABASE,
            "-v", "ON_ERROR_STOP=1", "-tAc", sql,
        ],
        capture_output=True,
        text=True,
    )
    if result.returncode != 0:
        raise RuntimeError(f"psql lỗi: {result.stderr.strip()}")
    return result.stdout.strip()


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

    print()
    print("=" * 62)
    print("BỘ TÀI KHOẢN DEMO (mật khẩu chung: %s)" % DEMO_PASSWORD)
    print("=" * 62)
    for username, email, first_name, last_name, role_name, _ in DEMO_USERS:
        print(f"  {role_name:<8} {email:<36} {first_name} {last_name}")
    print("=" * 62)


if __name__ == "__main__":
    main()
