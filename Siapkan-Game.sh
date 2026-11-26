#!/usr/bin/env bash
# SEKALI SAJA, SAAT MASIH ONLINE: pasang dependensi dari lockfile dan build versi produksi.
cd "$(dirname "$(readlink -f "$0")")" || exit 1
npm ci && npm run build && echo "Siap. Mulai sekarang cukup jalankan ./Mulai-Game.sh; internet boleh dimatikan."
