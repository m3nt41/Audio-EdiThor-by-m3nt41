#!/usr/bin/env bash
set -euo pipefail

toolchain=1.100.1
export PATH="${CARGO_HOME:-$HOME/.cargo}/bin:$PATH"
if ! command -v rustup >/dev/null 2>&1; then
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs \
    | sh -s -- -y --no-modify-path --profile minimal --default-toolchain none
fi
rustup toolchain install "$toolchain" --profile minimal --target wasm32-unknown-unknown
export RUSTUP_TOOLCHAIN="$toolchain"
npm run build
