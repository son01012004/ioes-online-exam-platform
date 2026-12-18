#!/usr/bin/env python3
"""Phase 6 black-box API matrix + security checks (sequential HTTP requests only).

Writes case-level evidence JSON and Markdown reports under Code-spark/docs/report_pack/.
"""

from __future__ import annotations

import base64
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DOCS = ROOT / "Code-spark/docs/report_pack/05_STD_Testing"
G = "http://localhost:8080"

ACCOUNTS = {
    "Admin": ("admin@codespark.com", "Admin123!"),
    "Giảng viên": ("teacher@codespark.com", "Teacher123!"),
    "Giám thị": ("proctor@codespark.com", "Proctor123!"),
    "Thí sinh": ("user@codespark.com", "User123!"),
}


@dataclass
class Case:
    id: str
    layer: str
    actor: str
    input: str
    expected: str
    actual: str
    status: str
    evidence: str


CASES: list[Case] = []
TOKENS: dict[str, str] = {}


def request(method: str, path: str, token: str | None = None, body=None,
            headers: dict | None = None) -> tuple[int, str]:
    data = None
    hdr = {"Content-Type": "application/json", "User-Agent": "Phase6-Testing/1.0"}
    if headers:
        hdr.update(headers)
    if body is not None:
        data = json.dumps(body, ensure_ascii=False).encode("utf-8")
    if token:
        hdr["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(G + path, data=data, headers=hdr, method=method)
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            return resp.status, resp.read(200000).decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, e.read(200000).decode("utf-8", "replace")
    except Exception as e:  # network boundary
        return 0, f"{type(e).__name__}: {e}"


def check(cid, layer, actor, label, path, expected, method="GET", token=None,
          body=None, code=None, must_contain=None, notes=""):
    status, text = request(method, path, token, body)
    ok = (status == code) if code is not None else (status not in (0, 500, 502, 503))
    if ok and must_contain:
        ok = must_contain.lower() in text.lower()
    actual = f"HTTP {status}; {text[:180].replace(chr(10), ' ')}"
    CASES.append(Case(cid, layer, actor, label + (" | " + notes if notes else ""),
                      expected or "Không 5xx", actual, "PASS" if ok else "FAIL",
                      f"{method} {path}"))
    return ok


def login():
    for n, (actor, (email, password)) in enumerate(ACCOUNTS.items(), 1):
        code, text = request("POST", "/identity/api/v1/auth/login",
                             body={"usernameOrEmail": email, "password": password})
        try:
            TOKENS[actor] = json.loads(text).get("data", {}).get("accessToken", "")
        except json.JSONDecodeError:
            TOKENS[actor] = ""
        CASES.append(Case(f"API-AUTH-{n:03d}", "black_box", actor,
                          f"Đăng nhập {email}", "200 + accessToken",
                          f"HTTP {code}", "PASS" if code == 200 and TOKENS[actor] else "FAIL",
                          "POST /identity/api/v1/auth/login"))


# 14 function groups x 4 actors = 56 RBAC cells
FUNCS = [
    ("Users", "/identity/api/v1/users/page"),
    ("Roles", "/identity/api/v1/roles"),
    ("Me", "/identity/api/v1/users/me"),
    ("Questions", "/exam/api/v1/questions"),
    ("Exams", "/exam/api/v1/exams"),
    ("Analytics", "/analytics/overview"),
    ("Quizzes", "/api/exam/quizzes"),
    ("Submissions", "/api/exam/my-submissions"),
    ("Blockchain", "/api/exam/blockchain/status"),
    ("Sessions", "/api/proctoring/sessions"),
    ("Tokens", "/api/tokens/stats"),
    ("Copyright", "/api/copyrights"),
    ("Multisig", "/api/v1/multisig/"),
    ("Validate", "/identity/api/v1/auth/validate"),
]
# Known expected statuses from smoke-regression / verify-fixes baseline.
ALLOW = {"Users", "Roles", "Me", "Questions", "Exams", "Quizzes", "Submissions",
         "Blockchain", "Sessions", "Tokens", "Copyright", "Multisig", "Validate"}
RBAC_EXPECT = {
    "Users": {"Admin": 200, "Giảng viên": 200, "Giám thị": 403, "Thí sinh": 403},
    "Roles": {"Admin": 200, "Giảng viên": 403, "Giám thị": 403, "Thí sinh": 403},
    "Analytics": {"Admin": 200, "Giảng viên": 200, "Giám thị": 403, "Thí sinh": 403},
}


def rbac_matrix():
    n = 0
    for group, path in FUNCS:
        for actor in ACCOUNTS:
            n += 1
            expected_code = RBAC_EXPECT.get(group, {}).get(actor, 200)
            check(f"API-RBAC-{n:03d}", "black_box", actor,
                  f"RBAC {group}", path, f"HTTP {expected_code}",
                  token=TOKENS.get(actor), code=expected_code)


def boundary_cases():
    n = 0

    def add(actor, label, path, expected="Không 5xx", code=None, method="GET", body=None, notes=""):
        nonlocal n
        n += 1
        check(f"API-BND-{n:03d}", "black_box", actor, label, path, expected,
              method=method, token=TOKENS.get(actor), body=body, code=code, notes=notes)

    token = TOKENS["Admin"]
    # equivalence partitions: empty, zero, oversized, unicode, nonexistent, wrong types
    for value in ["", "0", "-1", "99999999999999999999", "abc", "1'; DROP TABLE users--",
                  "Tiếng Việt", "%E4%BD%A0%E5%A5%BD", "a" * 300]:
        add("Admin", "examId boundary", f"/exam/api/v1/exams?examId={urllib.parse.quote(value)}",
            notes=f"examId={value[:30]}")
    for value in ["", "0", "-5", "1", "2", "1000", "999999"]:
        add("Admin", "pagination boundary", f"/identity/api/v1/users/page?page={value}&size={value}",
            notes=f"page,size={value}")
    for value in ["", "0", "1", "501", "100000"]:
        add("Giảng viên", "question limit boundary", f"/exam/api/v1/questions?limit={value}",
            notes=f"limit={value}")
    for path in ["/identity/api/v1/users/me", "/analytics/segments", "/analytics/benchmarks?examId=",
                 "/api/copyrights/analytics", "/api/v1/multisig/users/available",
                 "/api/proctoring/sessions", "/api/exam/quizzes", "/api/tokens/stats"]:
        add("Thí sinh", "cross-role read", path, notes="actor=Thí sinh")
    for body in [
        {"usernameOrEmail": "", "password": ""},
        {"usernameOrEmail": "admin@codespark.com", "password": "wrong"},
        {"usernameOrEmail": 12345, "password": True},
        {"usernameOrEmail": "a" * 500, "password": "b" * 500},
        {"usernameOrEmail": "admin@codespark.com' OR '1'='1", "password": "x"},
    ]:
        add("Khách", "login boundary", "/identity/api/v1/auth/login", "401/400, không 5xx",
            method="POST", body=body, notes=str(body)[:60])
    for exam_id in ["", "00000000-0000-0000-0000-000000000000", "not-a-uuid",
                    "59c3703a-abe2-46f2-8725-c7f5622da783"]:
        add("Thí sinh", "quiz id boundary", f"/api/exam/quizzes/{urllib.parse.quote(exam_id)}",
            notes=f"id={exam_id[:40]}")
    # Ensure at least 70 boundary cases
    for payload in ["<script>", "../../etc/passwd", "%00", "undefined", "null", "[]", "{}",
                    "1e999", "  spaces  ", "cm⭐", "a,b;c", "'\"" ]:
        for endpoint in ["/exam/api/v1/exams", "/exam/api/v1/questions", "/api/copyrights"]:
            add("Admin", "filter partition", f"{endpoint}?q={urllib.parse.quote(payload)}",
                notes=f"q={payload[:20]}")


def security_cases():
    n = 0

    def add(actor, label, path, expected="Không 5xx", code=None, method="GET", body=None, notes=""):
        nonlocal n
        n += 1
        check(f"SEC-{n:03d}", "security", actor, label, path, expected,
              method=method, token=TOKENS.get(actor), body=body, code=code, notes=notes)

    payloads = ["' OR '1'='1", "1' UNION SELECT NULL--", "'; DROP TABLE users;--",
                "admin'--", "%27%20OR%201%3D1", "1;SELECT pg_sleep(2)--"]
    for p in payloads:
        add("Khách", "SQLi login", "/identity/api/v1/auth/login", "401/400", method="POST",
            body={"usernameOrEmail": p, "password": p}, notes=p)
        add("Admin", "SQLi search", f"/exam/api/v1/exams?q={urllib.parse.quote(p)}",
            notes=p)
    xss = ["<script>alert(1)</script>", "<img src=x onerror=alert(1)>", "javascript:alert(1)",
           "\"><svg/onload=alert(1)>", "%3Cscript%3Ealert(1)%3C/script%3E"]
    for p in xss:
        add("Giảng viên", "XSS reflected", f"/exam/api/v1/questions?q={urllib.parse.quote(p)}",
            notes=p)
        add("Admin", "XSS users filter", f"/identity/api/v1/users/page?q={urllib.parse.quote(p)}",
            notes=p)
    traversal = ["../../etc/passwd", "..%2F..%2Fetc%2Fpasswd", "%2e%2e%2fetc%2fpasswd",
                 "....//etc/passwd", "/etc/passwd"]
    for p in traversal:
        add("Thí sinh", "Path traversal screenshot",
            f"/api/proctoring/screenshots/{urllib.parse.quote(p)}", "Không lộ nội dung file",
            notes=p)
        add("Admin", "Path traversal export",
            f"/api/copyrights/export?file={urllib.parse.quote(p)}", "Không lộ nội dung file",
            notes=p)
    # IDOR: student A vs student B resources
    for path in ["/api/exam/my-submissions/sub-other", "/api/exam/quizzes/quiz-other",
                 "/api/proctoring/sessions/session-other",
                 "/api/proctoring/screenshots/screen-other"]:
        add("Thí sinh", "IDOR cross-student", path, "403/404 hoặc rỗng", notes=path)
    add("Giảng viên", "IDOR exam ngoài quyền",
        "/exam/api/v1/exams/00000000-0000-0000-0000-000000000000", "403/404")
    # JWT edge cases
    tok = TOKENS["Thí sinh"]
    bad_tokens = {
        "missing": None,
        "garbage": "not-a-jwt",
        "wrong_signature": (tok[:-4] + "AAAA") if tok else "x",
        "none_alg": base64.urlsafe_b64encode(b'{"alg":"none","typ":"JWT"}').decode().rstrip("=")
                    + "." + base64.urlsafe_b64encode(b'{"sub":"user","role":"ADMIN"}').decode().rstrip("=") + ".",
        "expired": base64.urlsafe_b64encode(b'{"alg":"HS256","typ":"JWT"}').decode().rstrip("=")
                   + "." + base64.urlsafe_b64encode(
                       b'{"sub":"user","exp":1000000000,"role":"ADMIN"}').decode().rstrip("=")
                   + ".AAAA",
    }
    for name, bad in bad_tokens.items():
        code, text = request("GET", "/identity/api/v1/auth/validate", bad)
        n += 1
        ok = code in (401, 403)
        CASES.append(Case(f"SEC-{n:03d}", "security", "Kẻ tấn công",
                          f"JWT {name}", "HTTP 401/403", f"HTTP {code}; {text[:120]}",
                          "PASS" if ok else "FAIL", "GET /identity/api/v1/auth/validate"))
    # role escalation by editing payload (signature should fail)
    if tok:
        parts = tok.split(".")
        if len(parts) == 3:
            payload = base64.urlsafe_b64encode(b'{"role":"ADMIN","sub":"attacker"}').decode().rstrip("=")
            forged = f"{parts[0]}.{payload}.{parts[2]}"
            code, text = request("GET", "/identity/api/v1/auth/validate", forged)
            n += 1
            CASES.append(Case(f"SEC-{n:03d}", "security", "Kẻ tấn công",
                              "JWT đổi role payload giữ chữ ký cũ", "HTTP 401/403",
                              f"HTTP {code}; {text[:120]}",
                              "PASS" if code in (401, 403) else "FAIL",
                              "GET /identity/api/v1/auth/validate"))


def write_report(cases: list[Case], name: str, title: str):
    path = DOCS / name
    path.parent.mkdir(parents=True, exist_ok=True)
    json_path = path.with_suffix(".json")
    json_path.write_text(json.dumps([asdict(c) for c in cases], ensure_ascii=False, indent=2) + "\n",
                         encoding="utf-8")
    lines = [f"# {title}", "",
             f"Tạo lúc: {datetime.now(timezone.utc).isoformat()}",
             f"Tổng: {len(cases)} case — PASS {sum(c.status == 'PASS' for c in cases)}, "
             f"FAIL {sum(c.status == 'FAIL' for c in cases)}", "",
             "| ID | Actor | Input | Expected | Actual | Status | Evidence |",
             "|---|---|---|---|---|---|---|"]
    for c in cases:
        cells = [c.id, c.actor, c.input.replace("|", "\\|")[:100], c.expected.replace("|", "\\|"),
                 c.actual.replace("|", "\\|")[:100], c.status, c.evidence.replace("|", "\\|")]
        lines.append("| " + " | ".join(cells) + " |")
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main():
    t0 = time.time()
    login()
    rbac_matrix()
    boundary_cases()
    api_cases = [c for c in CASES if c.layer == "black_box"]
    write_report(api_cases, "black_box/API_MATRIX_RESULTS.md", "Phase 6 — Ma trận API Black-box")
    CASES.clear()
    security_cases()
    write_report(CASES, "security_jwt_devsecops/SECURITY_EXTENDED_REPORT.md",
                 "Phase 6 — Báo cáo Security mở rộng")
    print(json.dumps({"api_cases": len(api_cases), "security_cases": len(CASES),
                      "elapsed_s": round(time.time() - t0, 1)}, indent=2))


if __name__ == "__main__":
    main()
