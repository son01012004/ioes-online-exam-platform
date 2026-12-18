#!/usr/bin/env python3
"""Live JWT/security and blockchain tamper-proof checks against a running stack.

Writes raw JSON and a Vietnamese Markdown report under
Code-spark/docs/report_pack/05_STD_Testing/security_jwt_devsecops/.
"""

from __future__ import annotations

import base64
import json
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Tuple

import requests

ROOT = Path(__file__).resolve().parents[1]
GATEWAY = "http://localhost:8080"
OUT_DIR = ROOT / "Code-spark/docs/report_pack/05_STD_Testing/security_jwt_devsecops"
RAW_JSON = OUT_DIR / "jwt_security_results.json"
REPORT = OUT_DIR / "JWT_SECURITY_REPORT.md"

LOGIN = {
    "admin": ("admin@codespark.com", "Admin123!"),
    "teacher": ("teacher@codespark.com", "Teacher123!"),
    "student": ("user@codespark.com", "User123!"),
}


def b64url_decode(part: str) -> Dict:
    padded = part + "=" * (-len(part) % 4)
    return json.loads(base64.urlsafe_b64decode(padded).decode())


def _split(token: str) -> Tuple[str, str, str]:
    parts = token.split(".")
    if len(parts) != 3:
        raise ValueError("Invalid JWT: expected 3 parts")
    return parts[0], parts[1], parts[2]


def mutate_signature(token: str) -> str:
    h, p, s = _split(token)
    flipped = ("A" if s[0] != "A" else "B") + s[1:]
    return f"{h}.{p}.{flipped}"


def mutate_payload_role(token: str, new_role: str = "ADMIN") -> str:
    h, p, s = _split(token)
    payload = b64url_decode(p)
    if "roles" in payload and isinstance(payload["roles"], list):
        payload["roles"] = [new_role]
    else:
        payload["role"] = new_role
    encoded = base64.urlsafe_b64encode(
        json.dumps(payload, separators=(",", ":")).encode()
    ).decode().rstrip("=")
    return f"{h}.{encoded}.{s}"


def mutate_alg_none(token: str) -> str:
    h, p, s = _split(token)
    header = b64url_decode(h)
    header["alg"] = "none"
    encoded = base64.urlsafe_b64encode(
        json.dumps(header, separators=(",", ":")).encode()
    ).decode().rstrip("=")
    return f"{encoded}.{p}.{s}"


def login(role: str) -> str:
    email, password = LOGIN[role]
    response = requests.post(
        f"{GATEWAY}/identity/api/v1/auth/login",
        json={"usernameOrEmail": email, "password": password},
        timeout=15,
    )
    response.raise_for_status()
    return response.json()["data"]["accessToken"]


def status_of(response: requests.Response) -> int:
    return response.status_code


def run_checks() -> List[Dict]:
    results: List[Dict] = []
    student = login("student")
    admin = login("admin")
    expert_id = "59c3703a-abe2-46f2-8725-c7f5622da783"  # exam with real final submissions

    def record(cid, name, expected, actual, passed, evidence=""):
        results.append({
            "id": cid,
            "name": name,
            "expected": expected,
            "actual": actual,
            "status": "PASS" if passed else "FAIL",
            "evidence": evidence,
        })

    # J1 - no Authorization header
    r = requests.get(f"{GATEWAY}/api/copyrights", timeout=15)
    record("J1", "Không có header Authorization", 401, status_of(r), status_of(r) == 401)

    # J2 - tampered signature
    r = requests.get(
        f"{GATEWAY}/api/exam/my-submissions",
        headers={"Authorization": f"Bearer {mutate_signature(student)}"},
        timeout=15,
    )
    record("J2", "Token sai chữ ký (1 ký tự)", 401, status_of(r), status_of(r) == 401)

    # J3 - tampered payload role
    r = requests.get(
        f"{GATEWAY}/api/copyrights",
        headers={"Authorization": f"Bearer {mutate_payload_role(student)}"},
        timeout=15,
    )
    record("J3", "Payload đổi STUDENT→ADMIN, không ký lại", 401, status_of(r), status_of(r) == 401)

    # J4 - alg none
    r = requests.get(
        f"{GATEWAY}/api/exam/my-submissions",
        headers={"Authorization": f"Bearer {mutate_alg_none(student)}"},
        timeout=15,
    )
    record("J4", 'Token alg="none"', 401, status_of(r), status_of(r) == 401)

    # J5 - valid student token on teacher/admin endpoint
    for cid, path in (
        ("J5a", f"/analytics/answer-overlap?examId={expert_id}"),
        ("J5b", f"/identity/api/v1/users"),
    ):
        r = requests.get(f"{GATEWAY}{path}", headers={"Authorization": f"Bearer {student}"}, timeout=15)
        record(cid, f"STUDENT gọi API quản trị {path}", 403, status_of(r), status_of(r) == 403)

    # J6 - blockchain tamper proof (score 60 -> 100 -> restore)
    student_claim = b64url_decode(student.split(".")[1]).get("sub", "")
    def psql(db, sql):
        return subprocess.run(
            ["docker", "exec", "postgres-db", "psql", "-U", "postgres", "-d", db, "-tAc", sql],
            capture_output=True, text=True, timeout=20, check=True,
        ).stdout.strip()

    student_uuid = psql(
        "identity_db",
        "select id from users where username='{c}' or email='{c}' or email='{c}@codespark.com' limit 1".format(
            c=student_claim.replace("'", "")
        ),
    )
    query = (
        "select s.id, s.score from quiz_submissions s "
        "join exam_blockchain_records b on b.submission_id=s.id "
        "where b.status='SUCCESS' and s.student_id='{uid}' "
        "order by s.submitted_at desc limit 1"
    ).format(uid=student_uuid)
    raw = psql("exam_db", query)
    if not raw or "|" not in raw:
        record("J6", "Blockchain tamper-proof (có submission để test)", "có submission", raw or "không có", False)
        return results

    submission_id, original_score = [x.strip() for x in raw.split("|", 1)]
    verify_url = f"{GATEWAY}/api/exam/submissions/{submission_id}/blockchain"

    def verify():
        return requests.get(verify_url, headers={"Authorization": f"Bearer {student}"}, timeout=20).json()

    def set_score(score):
        subprocess.run(
            ["docker", "exec", "postgres-db", "psql", "-U", "postgres", "-d", "exam_db", "-c",
             f"UPDATE quiz_submissions SET score={score} WHERE id='{submission_id}';"],
            capture_output=True, text=True, timeout=20, check=True,
        )

    try:
        baseline = verify().get("data", {}).get("verified")
        tampered_score = 60 if int(original_score) != 60 else 100
        set_score(tampered_score)
        tampered = verify().get("data", {})
        set_score(int(original_score))
        restored = verify().get("data", {}).get("verified")
        passed = baseline is True and tampered.get("verified") is False and restored is True
        record(
            "J6", "Blockchain tamper-proof (đổi điểm → verify false → khôi phục)",
            "true → false → true",
            f"{baseline} → {tampered.get('verified')} → {restored}",
            passed,
            f"submission={submission_id}, score gốc={original_score}, score giả mạo={tampered_score}",
        )
    finally:
        set_score(int(original_score))

    # Ensure admin token still works (control check)
    r = requests.get(f"{GATEWAY}/analytics/overview", headers={"Authorization": f"Bearer {admin}"}, timeout=15)
    record("J7", "Token ADMIN hợp lệ (control)", 200, status_of(r), status_of(r) == 200)
    return results


def write_report(results: List[Dict]) -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "gateway": GATEWAY,
        "results": results,
        "summary": {
            "total": len(results),
            "pass": sum(1 for r in results if r["status"] == "PASS"),
            "fail": sum(1 for r in results if r["status"] == "FAIL"),
        },
    }
    RAW_JSON.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lines = [
        "# Báo cáo Kiểm thử Bảo mật JWT & DevSecOps",
        "",
        f"- Thời gian: `{payload['generated_at']}`",
        f"- Gateway: `{GATEWAY}`",
        f"- Tổng: **{payload['summary']['total']}** — PASS: **{payload['summary']['pass']}**, FAIL: **{payload['summary']['fail']}**",
        "",
        "| ID | Test case | Expected | Actual | Status |",
        "|---|---|---|---|---|",
    ]
    for r in results:
        lines.append(
            f"| {r['id']} | {r['name']} | {r['expected']} | {r['actual']} | {r['status']} |"
        )
    lines += ["", "## Ghi chú kỹ thuật", "",
              "- Tamper-proof đối soát SHA-256/Keccak trên `quiz_submissions.score`; dữ liệu DB đã được khôi phục sau test (submission có sẵn điểm 100 nên đổi sang 60 để mô phỏng giả mạo, đúng cơ chế 60→100).",
              "- Dữ liệu gốc: `jwt_security_results.json`.", ""]
    REPORT.write_text("\n".join(lines), encoding="utf-8")
    print(f"Wrote {REPORT}")
    print(json.dumps(payload["summary"]))


def main() -> None:
    results = run_checks()
    write_report(results)
    if any(r["status"] == "FAIL" for r in results):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
