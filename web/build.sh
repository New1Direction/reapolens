#!/bin/sh
# Builds the battle pages of the website into site/battle: the rules from core/ as WebAssembly, and a page for every fight with the
# numbers of today. Needs GitHub's own program signed in. The pictures in site/battle/cards come from web/cards.mjs.
set -eu
cd "$(dirname "$0")/.."
export PATH="/opt/homebrew/opt/lld/bin:$HOME/.blood/bin:$PATH"
# Homebrew's clang goes with wasm-ld, Apple's makes objects that it refuses.
(cd web && BLOOD_CC="${BLOOD_WASM_CC:-/opt/homebrew/opt/llvm/bin/clang}" blood build arena.rl_call --target wasm32-unknown-unknown --emit cdylib --opt z -o ../site/battle/rules.wasm && chmod 644 ../site/battle/rules.wasm) &
CLT=/Library/Developer/CommandLineTools
if [ -x "$CLT/usr/bin/clang" ]; then export BLOOD_CC="$CLT/usr/bin/clang" SDKROOT="${SDKROOT:-$CLT/SDKs/MacOSX.sdk}"; fi
mkdir -p .blood
blood build press.main -o .blood/press
wait $!
home=$(mktemp -d); trap 'rm -rf "$home"' EXIT
REPOLEN_HOME="$home" REPOLEN_NO_NOTES=1 REPOLEN_NO_JEV=1 .blood/press site/battle
