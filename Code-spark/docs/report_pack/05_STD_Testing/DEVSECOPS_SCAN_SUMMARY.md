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

## 4. Đợt vá `v1.2-secfix` (25/12/2026) — trước → sau

Mã trước vá: `45acc57`. Vá có kiểm soát, không nâng major Spring Boot/React/torch, không sửa logic nghiệp vụ:
- **Java (`discovery-service`/`eureka-server`):** Dockerfile thêm `apt-get update && apt-get upgrade -y`; `Code-spark/pom.xml` nâng `spring-boot-starter-parent` 3.3.0 → 3.3.11 (bản patch cuối của dòng 3.3); `discovery-service/pom.xml` khóa bản đã vá jackson 2.18.11, tomcat-embed 10.1.62, bcprov-jdk18on 1.85, freemarker 2.3.35, guava 33.7.2-jre, xstream 1.4.21, httpcore5 5.4.3, micrometer 1.15.12. Rebuild `code-spark/eureka-server:local` với `--no-cache`.
- **Node (`online-exam-service`):** tạo `services/online_exam_service/Dockerfile` multi-stage — builder nâng npm 12.2.3, cài đặt bằng `overrides` (`brace-expansion` 1.1.20, `cross-spawn` 7.1.2, `proxy-addr` 2.0.8, `body-parser` 2.4.0, `path-to-regexp` 8.4.0, `ws` 8.23.4, `lodash` 4.18.0, `engine.io` 6.6.13, `socket.io-parser` 4.2.8, `form-data` 4.0.7) và nâng trực tiếp `axios` ^1.22.0, `joi` ^18.3.2 (kèm `common-node`); stage runtime chạy `apk upgrade --no-cache` (BusyBox r9 → r13) rồi gỡ bundled npm khỏi image chạy thật, `command` trong compose đổi thành `node server.js` trực tiếp. Rebuild `code-spark/online-exam-service:local` với `--no-cache`.

| Đối tượng | Trước vá `45acc57` | Sau vá `v1.2-secfix` |
|---|---|---|
| `code-spark/eureka-server:local` | **16 CRITICAL / 56 HIGH** (OS 6 HIGH; Java jar 16 CRITICAL + 45 HIGH; pebble 5 HIGH) | **4 CRITICAL / 12 HIGH** (OS 0; Java jar 4 CRITICAL + 7 HIGH; pebble 5 HIGH) |
| `node:22-alpine` gốc / `online-exam-service` | Stock `node:22-alpine`: **1 CRITICAL / 39 HIGH** (BusyBox r9; bundled npm `brace-expansion`/`cross-spawn`/`tar`…) | Stock tag không đổi (vẫn 1/39 vì upstream chưa phát hành tag mới hơn lúc quét); image **`code-spark/online-exam-service:local` sau vá: 0 CRITICAL / 0 HIGH** |

Gitleaks chạy lại sau vá: vẫn **30 finding** (`generic-api-key` 28, `gcp-api-key` 2) — 29 ở `.env` cục bộ không được Git theo dõi, 1 placeholder tại `services/online_exam_service/README.md:813`. **0 secret thật** trong mã đã commit, không đổi so với trước vá.

**Lý do còn cảnh báo phía Java (chưa vá trong đợt này):** (1) `CVE-2026-59414` trên `spring-boot-autoconfigure`/`spring-boot-actuator-autoconfigure` 3.3.11 — Trivy không có `FixedVersion`; (2) các CRITICAL/HIGH còn lại trên `spring-webmvc`/`spring-beans`/`spring-expression` (Spring Framework 6.1.19), `spring-cloud-context` 4.1.4, `spring-boot` 3.3.11 đều chỉ có bản vá ở dòng 6.2/7.0 (Spring Framework 7) hoặc Spring Boot 3.5/4.0 — thuộc nâng minor/major, ngoài phạm vi “không đổi major” của đợt này; (3) 5 HIGH của binary `pebble` (Go stdlib v1.27.3) thuộc toolchain trong base image — tag `eclipse-temurin:21-jre` đã ở bản mới nhất lúc pull, không vá được bằng dependency ứng dụng. Hướng tiếp theo: nâng Spring Boot 3.3 → 3.5 trong đợt nâng cấp có kiểm thử riêng, và đưa Trivy/Gitleaks vào CI như cổng chặn CRITICAL mới.

**Thời gian quét lại:** Trivy Eureka sau vá 2026-12-25T04:02Z (11:02+07:00), Trivy online-exam 2026-12-25T04:00Z, Gitleaks 2026-12-25T03:44–04:00Z; cùng vulnerability DB với lần quét trước.
