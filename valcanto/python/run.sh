#!/usr/bin/env bash
# Runs the Python edition on http://localhost:8001
cd "$(dirname "$0")"
pip install -q -r requirements.txt
exec uvicorn app.main:app --port 8001 "$@"
