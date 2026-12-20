# syntax=docker/dockerfile:1
# api-gateway — multi-stage build từ source (root Code-spark là build context).
FROM maven:3.9.9-eclipse-temurin-21 AS builder
WORKDIR /build

COPY pom.xml /root/pom-parent.xml
RUN cd /root && mvn -B -ntp install:install-file -N \
      -Dfile=/root/pom-parent.xml -DgroupId=com.codespark \
      -DartifactId=code_spark -Dversion=1.0.0-SNAPSHOT -Dpackaging=pom

COPY services/api-gateway/pom.xml pom.xml
COPY services/api-gateway/src src
RUN MAVEN_OPTS="-Xmx512m" mvn -B -ntp clean package -DskipTests

WORKDIR /build/extracted
RUN java -Djarmode=layertools -jar /build/target/api-gateway-1.0.0-SNAPSHOT.jar extract

FROM eclipse-temurin:21-jre
WORKDIR /app

RUN groupadd -r appgroup && useradd -r -g appgroup appuser \
    && mkdir -p /var/log && chown -R appuser:appgroup /var/log

COPY --from=builder /build/extracted/dependencies/ ./
COPY --from=builder /build/extracted/spring-boot-loader/ ./
COPY --from=builder /build/extracted/snapshot-dependencies/ ./
COPY --from=builder /build/extracted/application/ ./

ENV JAVA_OPTS="-Xms128m -Xmx384m -XX:+UseSerialGC -Djava.security.egd=file:/dev/./urandom -Dnetty.tryReflectionEquals=false"
ENV CONTAINER_MAX_MEMORY="512m"

USER appuser
EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --start-period=45s --retries=5 \
  CMD curl -fsS http://localhost:8080/actuator/health >/dev/null 2>&1 || exit 1

ENTRYPOINT ["sh", "-c", "exec java ${JAVA_OPTS} org.springframework.boot.loader.launch.JarLauncher"]
