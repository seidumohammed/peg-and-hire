FROM node:22-alpine AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY web/ ./
RUN npm run build

FROM eclipse-temurin:25-jdk AS server
WORKDIR /server
COPY server/.mvn .mvn
COPY server/mvnw server/pom.xml ./
RUN sh ./mvnw -B -ntp -q dependency:go-offline
COPY server/src src
COPY --from=web /web/dist src/main/resources/static
RUN sh ./mvnw -B -ntp -q package -DskipTests \
    && java -Djarmode=tools -jar target/peg-and-hire.jar extract --destination out

FROM eclipse-temurin:25-jre
WORKDIR /app
RUN useradd --system --no-create-home peg
COPY --from=server /server/out/ ./
# Sized for a server with 512 MB. The cache below only works with the same settings.
ENV JAVA_OPTS="-Xmx200m -Xss512k -XX:+UseSerialGC -XX:MaxMetaspaceSize=140m -XX:ReservedCodeCacheSize=48m -XX:TieredStopAtLevel=1"
# Starts the application once and saves the prepared classes, so later starts are quicker.
# The class memory limit is left out here, because it also limits the size of the cache.
RUN java $(echo "$JAVA_OPTS" | sed 's/-XX:MaxMetaspaceSize=[^ ]*//') -XX:AOTCacheOutput=app.aot -Dspring.context.exit=onRefresh \
      -Dspring.profiles.active=training -jar peg-and-hire.jar > /tmp/training.log 2>&1 \
      || (cat /tmp/training.log && exit 1); \
    test -s app.aot && rm -f app.aot.config /tmp/training.log
USER peg
ENV SECURE_COOKIES=true
CMD ["sh", "-c", "exec java $JAVA_OPTS -XX:AOTCache=app.aot -jar peg-and-hire.jar"]
