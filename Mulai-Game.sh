#!/usr/bin/env bash
# Malam di Seberang - start sekali klik untuk Linux (tidak butuh internet).
cd "$(dirname "$(readlink -f "$0")")" || exit 1
if ! command -v node >/dev/null 2>&1; then echo "Node.js 24 LTS belum terpasang."; read -r -p "Tekan Enter…"; exit 1; fi
node scripts/start.mjs "$@" || { read -r -p "Ada masalah (lihat pesan di atas). Tekan Enter…"; exit 1; }
