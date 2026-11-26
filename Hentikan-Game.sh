#!/usr/bin/env bash
cd "$(dirname "$(readlink -f "$0")")" || exit 1
node scripts/stop.mjs
