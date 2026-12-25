#!/bin/zsh
set -e
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if [[ ! -f node_modules/playwright/index.js ]]; then npm ci --include=dev --no-fund --no-audit; fi
npm test
npm run check
