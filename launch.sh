#!/usr/bin/env sh
# Launch PhiloTerra on macOS or Linux. Options: --prod, --lan, --no-open, --help
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "PhiloTerra needs Node.js (20.19+ or 22.12+). Install the LTS version from https://nodejs.org" >&2
  exit 1
fi
exec node scripts/launch.mjs "$@"
