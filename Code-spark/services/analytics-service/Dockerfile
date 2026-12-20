# syntax=docker/dockerfile:1
# analytics-service — multi-stage, RAM-safe (root Code-spark là build context).
FROM maven:3.9.9-eclipse-temurin-21 AS builder
WORKDIR /build

COPY pom.xml /root/pom-parent.xml
RUN cd /root && mvn -B -ntp install:install-file -N \
      -Dfile=/root/pom-parent.xml -DgroupId=com.codespark \
      -DartifactId=code_spark -Dversion=1.0.0-SNAPSHOT -Dpackaging=pom

COPY services/common-library/pom.xml .mvn-parent/common-library/pom.xml
COPY services/common-library/src .mvn-parent/common-library/src
RUN mvn -B -ntp -f .mvn-parent/common-library/pom.xml clean install -DskipTests

COPY services/analytics-service/pom.xml pom.xml
COPY services/analytics-service/src src
RUN MAVEN_OPTS="-Xmx512m" mvn -B -ntp clean package -DskipTests

WORKDIR /build/extracted
RUN java -Djarmode=layertools -jar /build/target/analytics-service-1.0.0-SNAPSHOT.jar extract

FROM eclipse-temurin:21-jre
WORKDIR /app

RUN groupadd -r appgroup && useradd -r -g appgroup appuser \
    && mkdir -p /var/log && chown -R appuser:appgroup /var/log

COPY --from=builder /build/extracted/dependencies/ ./
COPY --from=builder /build/extracted/spring-boot-loader/ ./
COPY --from=builder /build/extracted/snapshot-dependencies/ ./
COPY --from=builder /build/extracted/application/ ./

ENV JAVA_OPTS="-Xms128m -Xmx384m -XX:+UseSerialGC -Djava.security.egd=file:/dev/./urandom -Dspring.kafka.consumer.max-poll-records=200"
ENV CONTAINER_MAX_MEMORY="512m"

USER appuser
EXPOSE 9036

HEALTHCHECK --interval=15s --timeout=5s --start-period=60s --retries=5 \
  CMD curl -fsS http://localhost:9036/actuator/health >/dev/null 2>&1 || exit 1

ENTRYPOINT ["sh", "-c", "exec java ${JAVA_OPTS} org.springframework.boot.loader.launch.JarLauncher"]
