#!/usr/bin/env bash
# Maven with this project's Java 25. Build files stay outside the synced folder.
set -euo pipefail
cd "$(dirname "$0")/../server"
if [ -z "${CI:-}" ]; then
  JAVA_HOME="$(ls -d "$HOME"/.jdks/jdk-25* | sort -V | tail -1)"
  export JAVA_HOME
  # Java needs a plain folder for its small socket files on Windows.
  mkdir -p "$HOME/.peg-and-hire/tmp"
  JAVA_TOOL_OPTIONS="-Djdk.net.unixdomain.tmpdir=$(cygpath -m "$HOME/.peg-and-hire/tmp")"
  export JAVA_TOOL_OPTIONS
  set -- "-Dbuild.dir=$(cygpath -m "$HOME/.peg-and-hire/build")" "$@"
fi
exec bash ./mvnw -B -ntp "$@"
