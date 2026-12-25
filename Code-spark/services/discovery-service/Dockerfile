FROM eclipse-temurin:21-jre

# v1.2-secfix: vá gói OS của base image (libc/libc-bin/login.defs/passwd)
RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

ARG JAR_FILE=target/*.jar
WORKDIR /app

RUN groupadd -r appgroup && useradd -r -g appgroup appuser

COPY ${JAR_FILE} app.jar
RUN chown -R appuser:appgroup /app

ENV JAVA_OPTS="\
  -Xms384m \
  -Xmx384m \
  -XX:+UseZGC \
  -XX:MaxGCPauseMillis=100 \
  -XX:+HeapDumpOnOutOfMemoryError \
  -XX:HeapDumpPath=/var/log/heapdump.hprof \
  -Djava.security.egd=file:/dev/./urandom \
  -Dspring.backgroundpreinitializer.ignore=true"

ENV CONTAINER_MAX_MEMORY="512m"

RUN mkdir -p /var/log && chown -R appuser:appgroup /var/log

USER appuser

EXPOSE 9999

HEALTHCHECK --interval=30s --timeout=3s --start-period=30s --retries=3 \
  CMD wget -q -O - http://localhost:9999/actuator/health >/dev/null 2>&1 || exit 1

ENTRYPOINT ["sh", "-c", "java ${JAVA_OPTS} -jar /app/app.jar"]
