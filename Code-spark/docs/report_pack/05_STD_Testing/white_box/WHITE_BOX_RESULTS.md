# Kết quả Kiểm thử White-box

Thời gian chạy: 2026-12-18 (Phase 3, baseline `b9ceb2f`).

| Nhóm | Lệnh | Phạm vi | Kết quả | Trạng thái |
|---|---|---|---|---|
| Python unit tests | `python -m pytest Code-spark/services/proctoring-service/ai-service/tests scripts/tests -q` | 20 test Temporal Debounce/Head-pose + 4 test JWT mutation helpers + 2 test load-test metrics + 2 test ablation + 2 test chart helpers | 33 passed | PASS |
| Frontend unit tests | `npx vitest run --config vitest.config.unit.ts` | 6 file: WebAuthn, screenShareManager, proctoring constants, Excel helpers, admin warning banner | 28 passed (6 files) | PASS |
| TypeScript + build | `npm run build:check` | `tsc -b && vite build` | build thành công (cảnh báo chunk >500 kB) | PASS |
| Integration regression | `bash Code-spark/scripts/smoke-regression.sh` | 26 endpoint/health check qua Gateway và các service | PASS=26 FAIL=0 | PASS |
| Integration fixes | `bash Code-spark/scripts/verify-fixes.sh` | 18 kiểm tra hồi quy DevSecOps/API | PASS=18 FAIL=0 | PASS |
| Backend Java/Node unit | — | Không có suite `*Test.java`/unit test riêng ngoài các script integration ở trên | Không áp dụng | N/A |

## Ghi chú

- Trong Phase 3 đã sửa 3 lỗi TypeScript có sẵn ở baseline cản trở `build:check`: import cấu hình Vitest tách riêng (bỏ block `test` khỏi `vite.config.ts`), kiểu constraint `getDisplayMedia`, và kiểu state của `useAdminWarningBanner`.
- Các test mới của Phase 3 nằm tại `scripts/tests/test_jwt_security.py`, `scripts/tests/test_load_test_hot_apis.py`, `scripts/tests/test_measure_debounce_ablation.py`, `scripts/tests/test_generate_report_charts.py`.
