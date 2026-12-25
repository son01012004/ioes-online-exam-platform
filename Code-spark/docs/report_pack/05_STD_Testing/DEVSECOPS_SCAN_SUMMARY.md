# Tóm tắt quét DevSecOps — Gitleaks & Trivy (cục bộ)

- **Thời điểm chạy:** 25/12/2026, 10:22–10:24 (+07:00)
- **Phạm vi:** toàn bộ cây `Code-spark/` (filesystem) và 2 image cục bộ; chỉ đọc, không sửa code ứng dụng/Dockerfile nghiệp vụ, không chạy lại benchmark tải.
- **Công cụ:** Gitleaks `v8.30.1` (Docker `zricethezav/gitleaks`), Trivy `0.77.0` (Docker `aquasec/trivy`, vulnerability DB bản 2 tải ngày 25/12/2026).
- **Cách chạy:** `gitleaks detect --source=/path (Code-spark) --no-git --report-format=json`; `trivy image --severity HIGH,CRITICAL` cho `code-spark/eureka-server:local` (qua `docker save` → `--input`, vì Trivy trong container không thấy image local) và `node:22-alpine`. Riêng `trivy fs Code-spark/` **không hoàn tất**: Maven Central trả `429 Too Many Requests` khi Trivy suy luận dependency Java từ POM — đã ghi nhận thay vì bỏ qua, và thay bằng quét image ở trên như phạm vi cho phép.

## 1. Gitleaks (rò rỉ secret)

Quét ~60,99 MB trong 7,2 giây, **30 finding trên 16 file**: `generic-api-key` 28, `gcp-api-key` 2. Không có finding thuộc rule khóa riêng (private key) trong cây đã quét.

| Nhóm file | Finding | Đánh giá |
|---|---|---|
| 15 file `.env` cục bộ (`Code-spark/.env` và `.env` từng service, gồm 2 `gcp-api-key`) | 29 | **Key thử nghiệm cục bộ.** Các file này không được Git theo dõi (`git ls-files` không có `.env`) và đã bị chặn bởi `.gitignore`. Giá trị là secret môi trường dev (JWT/DB/Ganache mẫu), không phải secret production bị commit. |
| `services/online_exam_service/README.md:813` (có trong Git) | 1 | Ví dụ minh họa dạng base64 trong tài liệu (`PROCTORING_SERVICE_TOKEN_B64=...` — chuỗi không kèm tiền tố `Bearer `). Đây là placeholder trong README, không phải token thật; vẫn là điểm nên rà soát/xóa khỏi tài liệu khi phát triển tiếp. |

Kết luận Gitleaks: **0 secret thật bị đưa vào mã nguồn đã commit** trong lần quét này; 29/30 finding nằm ở file `.env` cục bộ không được commit. Hạn chế: lần quét dùng `--no-git` trên working tree, chưa quét toàn bộ lịch sử commit từng nhánh.

## 2. Trivy (lỗ hổng dependency/base image, mức HIGH/CRITICAL)

| Đối tượng quét | CRITICAL | HIGH | Tổng | Ghi chú chính |
|---|---|---|---|---|
| `code-spark/eureka-server:local` (Ubuntu 26.04 + Java jar + pebble) | **16** | **56** | 72 | OS: 6 HIGH. Java jar: 16 CRITICAL + 45 HIGH (ví dụ họ `jackson-core`/`jackson-databind 2.17.1`, `guava 33.0.0-jre`, `xstream 1.4.20`, `micrometer-core 1.13.0` — đều có bản vá). `pebble` (Go stdlib): 5 HIGH. |
| `node:22-alpine` (Alpine 3.25.1 + Node package) | **1** | **39** | 40 | OS: 3 HIGH (`busybox` → 1.38.0-r12). Node: 36 HIGH + 1 CRITICAL (`brace-expansion 2.0.2`, `cross-spawn 7.0.6` → 7.1.0 — đều có bản vá). |

**Lệnh đầy đủ (reproducibility):** `docker run --rm aquasec/trivy:latest image --severity HIGH,CRITICAL --format json <image>`; bản Eureka chạy thêm `--input eureka.tar` sau `docker save`. Số liệu là theo DB tại thời điểm chạy — Trivy/DB sẽ thay đổi theo thời gian nên con số này là ảnh chụp 25/12/2026, không phải hằng số.

**Hướng xử lý (không thực hiện trong đợt này):** (1) nâng tag/digest base image (`eclipse-temurin:21-jre`, `node:22-alpine`) lên bản đã vá OS (busybox/libc); (2) nâng dependency Java qua bản Spring Boot/dependency mới hơn và cập nhật thư viện Node (`brace-expansion`, `cross-spawn` có fixed version rõ ràng); (3) đưa Trivy + Gitleaks vào CI/CD như cổng chặn (fail pipeline khi có CRITICAL mới), thay vì quét thủ công cục bộ.

## 3. Giới hạn trung thực

Đây là bước quét bảo mật chuỗi cung ứng và cấu hình ở mức cục bộ; việc tích hợp DevSecOps CI/CD tự động đầy đủ (SAST/DAST trên pipeline và quản lý khóa ví bằng KMS/HSM) nằm trong Hướng phát triển. Quét `trivy fs` trên POM Java còn bị chặn bởi giới hạn tải Maven (429) nên chưa có số liệu filesystem-dependency hoàn chỉnh — cần cache `~/.m2` trong CI hoặc quét bằng image đã build như trên.
