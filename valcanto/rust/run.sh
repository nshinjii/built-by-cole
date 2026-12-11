#!/usr/bin/env bash
# Runs the Rust edition on http://localhost:8002
cd "$(dirname "$0")"
exec cargo run --release "$@"
