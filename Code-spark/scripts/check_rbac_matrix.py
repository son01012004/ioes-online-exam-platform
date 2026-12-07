#!/usr/bin/env python3
"""Kiểm tra ma trận RBAC của 4 vai trò demo qua API Gateway.

Mỗi endpoint kèm danh sách vai trò ĐƯỢC phép truy cập:
  - vai trò ngoài danh sách phải nhận 403
  - vai trò trong danh sách không được nhận 403 (có thể là 200/404 tuỳ dữ liệu)

Các endpoint ghi dùng id không tồn tại nên không làm thay đổi dữ liệu thật.
"""

import base64
import json
import sys
import urllib.error
import urllib.request

BASE = "http://127.0.0.1:8080"
PASSWORD = "Demo@2026"

ACCOUNTS = [
    ("admin", "minhtq.admin@codespark.com"),
    ("teacher", "hongnhung.gv@codespark.com"),
    ("proctor", "anhung.giamthi@codespark.com"),
    ("student", "minhanh.sv@codespark.com"),
]

# Id không tồn tại — dùng để kiểm tra lớp phân quyền mà không sửa dữ liệu.
FAKE_ID = "00000000-0000-4000-8000-000000000000"

ALL = {"admin", "teacher", "proctor", "student"}
STAFF = {"admin", "teacher", "proctor"}
MANAGE = {"admin", "teacher"}
ADMIN_ONLY = {"admin"}

ENDPOINTS = [
    ("GET", "/analytics/overview", "Phân tích tổng quan", MANAGE),
    ("GET", "/analytics/segments", "Phân nhóm học sinh", MANAGE),
    ("GET", "/analytics/kpis", "KPI hệ thống", ADMIN_ONLY),
    ("GET", "/analytics/dashboard", "Dashboard hệ thống", ADMIN_ONLY),
    ("GET", "/api/proctoring/sessions", "Danh sách phiên giám sát", ALL),
    ("GET", f"/api/proctoring/sessions/{FAKE_ID}/events", "Lịch sử vi phạm", STAFF),
    ("POST", f"/api/proctoring/sessions/{FAKE_ID}/terminate", "Kết thúc phiên giám sát", STAFF),
    ("POST", f"/api/proctoring/sessions/{FAKE_ID}/warning", "Gửi cảnh báo", STAFF),
    ("GET", "/identity/api/v1/users", "Danh sách người dùng", MANAGE),
    ("GET", "/api/tokens/admin/stats", "Thống kê token", ADMIN_ONLY),
    ("POST", f"/exam/api/v1/exams/{FAKE_ID}/generate-questions", "Sinh câu hỏi cho đề", MANAGE),
    ("PUT", f"/exam/api/v1/exams/{FAKE_ID}/status", "Đổi trạng thái đề", MANAGE),
    ("DELETE", f"/exam/api/v1/exams/{FAKE_ID}", "Xoá đề thi", MANAGE),
    ("POST", "/exam/api/v1/questions/generate?count=0", "Sinh câu hỏi từ ngân hàng", MANAGE),
]


def request(url, method="GET", token=None, body=None):
    req = urllib.request.Request(url, method=method)
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, data=data, timeout=20) as resp:
            return resp.status, resp.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()
    except Exception as e:  # noqa: BLE001
        return 0, str(e)


def login(email):
    status, raw = request(
        f"{BASE}/identity/api/v1/auth/login",
        method="POST",
        body={"usernameOrEmail": email, "password": PASSWORD},
    )
    if status != 200:
        sys.exit(f"Đăng nhập thất bại ({status}): {raw[:200]}")
    return json.loads(raw)["data"]["accessToken"]


def main():
    tokens = {name: login(email) for name, email in ACCOUNTS}
    names = [name for name, _ in ACCOUNTS]

    print("Ma trận RBAC — mã HTTP (403 = bị chặn, mã khác = đã qua lớp phân quyền)")
    print()
    header = f"{'endpoint':<34}" + "".join(f"{n:>9}" for n in names)
    print(header)
    print("-" * len(header))

    failed = []
    for method, path, label, allowed in ENDPOINTS:
        cells = []
        for name in names:
            code, _ = request(f"{BASE}{path}", method=method, token=tokens[name])
            cells.append(code)
            should_allow = name in allowed
            is_blocked = code == 403
            if should_allow == is_blocked:
                failed.append((label, name, code))
        print(f"{label:<34}" + "".join(f"{c:>9}" for c in cells))

    print()
    if failed:
        print("SAI LỆCH so với ma trận mong đợi:")
        for label, name, code in failed:
            print(f"  - {label} / {name}: HTTP {code}")
    else:
        print("Tất cả ô khớp với ma trận mong đợi.")

    print()
    print("Vai trò đọc từ JWT:")
    for name in names:
        payload = tokens[name].split(".")[1]
        payload += "=" * (-len(payload) % 4)
        claims = json.loads(base64.urlsafe_b64decode(payload))
        print(f"  {name:<9} roles={claims.get('roles')}  perms={len(claims.get('permissions', []))}")

    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
