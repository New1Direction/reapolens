#!/bin/sh
# Builds what the MCP tests run: the server with a relay for a network, and its pure half as WASM.
set -eu
cd "$(dirname "$0")/../.."
out=mcp/tests/.build
mkdir -p "$out"
export PATH="/opt/homebrew/opt/lld/bin:$HOME/.blood/bin:$PATH"
CLT=/Library/Developer/CommandLineTools
native() {
  if [ -x "$CLT/usr/bin/clang" ]; then
    export BLOOD_CC="${BLOOD_CC:-$CLT/usr/bin/clang}" SDKROOT="${SDKROOT:-$CLT/SDKs/MacOSX.sdk}"
  fi
  blood build mcptest.main -o "$out/server"
}
wasm() {
  export BLOOD_CC="${BLOOD_WASM_CC:-/opt/homebrew/opt/llvm/bin/clang}"
  (cd mcp/tests/wasm && blood build mcpwasm.rl_call --target wasm32-unknown-unknown --emit cdylib --opt z -o ../.build/mcp.wasm)
  node -e 'const fs=require("fs"),d=process.argv[1];fs.writeFileSync(d+"/wasm-bytes.js","export const WASM_BASE64 = \x27"+fs.readFileSync(d+"/mcp.wasm").toString("base64")+"\x27;\n")' "$out"
  cp extension/src/core/bridge.js "$out/bridge.js"
}
(unset BLOOD_CC; native) &
(unset BLOOD_CC SDKROOT; wasm) &
wait %1
wait %2
