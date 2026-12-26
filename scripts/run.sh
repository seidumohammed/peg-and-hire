#!/usr/bin/env bash
# Runs the built application on port 8120 with the built website, as in production.
set -euo pipefail
cd "$(dirname "$0")/.."
bash scripts/db.sh start < /dev/null > /dev/null 2>&1
JAVA="$(ls -d "$HOME"/.jdks/jdk-25* | sort -V | tail -1)/bin/java"
mkdir -p "$HOME/.peg-and-hire/tmp" "$HOME/.peg-and-hire/run"
# A copy, so a new build does not fail because the old file is in use.
cp "$HOME/.peg-and-hire/build/peg-and-hire.jar" "$HOME/.peg-and-hire/run/app.jar"
export API_DOCS=true SIGN_UPS_PER_HOUR=1000
exec "$JAVA" -Xmx256m -XX:+UseSerialGC \
  "-Djdk.net.unixdomain.tmpdir=$(cygpath -m "$HOME/.peg-and-hire/tmp")" \
  -jar "$(cygpath -m "$HOME/.peg-and-hire/run/app.jar")" \
  "--spring.web.resources.static-locations=file:$(cygpath -m "$PWD")/web/dist/" "$@"
