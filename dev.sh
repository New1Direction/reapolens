#!/bin/sh
# Dev helper: puts Blood on PATH and points it at the Command Line Tools clang.
set -eu
export PATH="$HOME/.blood/bin:$PATH"
CLT=/Library/Developer/CommandLineTools
if [ -x "$CLT/usr/bin/clang" ]; then
  export BLOOD_CC="${BLOOD_CC:-$CLT/usr/bin/clang}"
  export SDKROOT="${SDKROOT:-$CLT/SDKs/MacOSX.sdk}"
fi
root="$(cd "$(dirname "$0")" && pwd)"
cd "$root"
# The core must not be able to reach anything outside: no function in it may ask for a service.
sealed() {
  if grep -rnE '(^|[^[:alnum:]_.])(needs|provide)[[:space:]]*\{|(^|[[:space:]])extern[[:space:]]' "$1" --include='*.blood' \
      | grep -vE '^[^:]+:[0-9]+:[[:space:]]*//'; then
    echo "$1: the core may not declare needs (see core/package.blood)" >&2
    return 1
  fi
}
# What has to be on this Mac, and what for. Says all that's missing, not only the first.
doctor() {
  bad=0
  has() { if [ -n "$2" ]; then echo "  ✓ $1: $2"; else echo "  ✗ $1: missing. $3"; bad=1; fi; }
  may() { if [ -n "$2" ]; then echo "  ✓ $1: $2"; else echo "  · $1: not here. $3"; fi; }
  has "Blood 0.0.22" "$(blood --version 2>/dev/null | grep -o '0\.0\.22' | head -1)" "blood toolchain install 0.0.22"
  has "Apple's compiler" "$(xcrun -f clang 2>/dev/null || true)" "xcode-select --install"
  has "Node" "$(node --version 2>/dev/null || true)" "Runs JavaScript parts and the extension's tests"
  has "Python 3" "$(python3 -V 2>/dev/null || true)" "Runs Python parts"
  has "LLVM, for the extension's core" "$(ls /opt/homebrew/opt/llvm/bin/clang 2>/dev/null || true)" "brew install llvm"
  has "lld, for the extension's core" "$(ls /opt/homebrew/opt/lld/bin/wasm-ld 2>/dev/null || true)" "brew install lld"
  has "The extension's packages" "$(ls -d extension/node_modules 2>/dev/null || true)" "cd extension && npm install"
  may "Java" "$(ls /opt/homebrew/opt/openjdk*/bin/javac 2>/dev/null | head -1 || true)" "Only for Java parts"
  may "Go" "$(command -v go || true)" "Only for Go parts"
  may "An AI's program" "$(command -v claude || command -v codex || command -v agy || true)" "Claude Code, Codex or Antigravity. Only for the chat, ideas and hard tests; a key in Settings does too"
  free=$(df -k "$root" | awk 'NR==2 {print int($4 / 1048576)}')
  if [ "$free" -ge 3 ]; then echo "  ✓ Free space: $free GB"; else echo "  · Free space: only $free GB. A full build needs about 3"; fi
  return $bad
}
# One step of `verify`: quiet when it's fine, the end of what it said when it isn't.
step() {
  name="$1"; shift
  log="$root/.blood/verify.log"; began=$(date +%s)
  if "$@" >"$log" 2>&1; then echo "  ✓ $name ($(($(date +%s) - began)) s)"; else echo "  ✗ $name"; tail -30 "$log"; failed="$failed $name."; fi
}
# The program in the extension has to be the one that these sources make.
same_core() { git diff --quiet HEAD -- extension/src/core/wasm-bytes.js || { echo "extension/src/core/wasm-bytes.js isn't what core/ makes. Commit the new one."; return 1; }; }
case "${1:-test}" in
  test)  shift 2>/dev/null || true; blood test core repolen app app/icon --all-reaching "$@" ;;
  check) sealed core && blood check core repolen app shots icon mcptest mcpwasm arena press ;;
  doctor) doctor ;;
  # Everything there is to check, one after the other. Takes a few minutes.
  verify) mkdir -p .blood; failed=""
         step "Tools" "$0" doctor
         step "Types, and a core that asks for nothing" "$0" check
         step "Blood tests" blood test core repolen app app/icon --all-reaching
         step "Extension: rebuilt, its tests, Chrome" "$0" ext
         step "The extension has this very core" same_core
         step "MCP server" "$0" mcp
         step "The 31 labeled repos" sh -c 'blood build repolen.main --release -o .blood/repolen-verify && .blood/repolen-verify eval'
         rm -f .blood/repolen-verify
         [ -z "$failed" ] || { echo; echo "Not fine:$failed" >&2; exit 1; }
         echo; echo "All fine." ;;
  build) blood build repolen.main -o ./repolen ;;
  run)   shift; blood build repolen.main -o ./repolen >/dev/null && ./repolen "$@" ;;
  # The Mac app: ReapoLens.app, next to this file. Nothing is installed; open it from the Finder.
  app)   mkdir -p .blood
         # A build that fails must not pack the program from last time.
         blood build app.main --release -o .blood/ReapoLens || exit 1
         blood build icon.main -o .blood/icon || exit 1
         rm -rf ReapoLens.app && mkdir -p ReapoLens.app/Contents/MacOS ReapoLens.app/Contents/Resources
         cp .blood/ReapoLens ReapoLens.app/Contents/MacOS/ReapoLens && cp app/Info.plist ReapoLens.app/Contents/Info.plist
         .blood/icon app/icon/icon.svg ReapoLens.app/Contents/Resources/AppIcon.icns
         # Their licenses ask for it: the credits come with every copy.
         cp THIRD_PARTY_NOTICES.md ReapoLens.app/Contents/Resources/
         codesign --force --sign - ReapoLens.app && echo "ReapoLens.app is ready" ;;
  # Pictures of the screens, without opening a window: ./dev.sh shot out.png "shelf;ask=parse json"
  shot)  blood build shots.main -o .blood/shots >/dev/null && REPOLEN_SHOT="${3:-rising}" .blood/shots --headless-render "${2:-shot.png}" --frames 60 ;;
  # The MCP server: the original's own tests, then the port's. See mcp/README.md for the comparisons.
  mcp)   "$root/mcp/tests/build.sh" && cd "$root/extension" && npx vitest run --root ../mcp/tests ;;
  # The battle pages of the website, with today's numbers. Looks only; publishing is a step of its own.
  battle) "$root/web/build.sh" && node "$root/web/cards.mjs" ;;
  # The extension: build the Blood core to WASM, run RepoLens's tests on it, then check it in Chrome.
  ext)   "$root/wasm/build.sh" && cd "$root/extension" && npx vitest run && npm run -s test:chrome ;;
  *)     echo "usage: ./dev.sh doctor|verify|test|check|build|run <repo>|app|shot|mcp|ext|battle" >&2; exit 2 ;;
esac
