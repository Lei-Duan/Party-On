#!/bin/zsh
set -e
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null || ! node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0:1)"; then
  echo "请先安装 Node.js 22 或更高版本。"
  exit 1
fi
if [[ ! -f node_modules/ws/index.js || ! -f node_modules/qrcode/lib/index.js ]]; then
  npm ci --omit=dev --no-fund --no-audit
fi
export PORT="${PORT:-4286}"
if /usr/bin/curl -fsS --max-time 2 "http://127.0.0.1:$PORT/setup" 2>/dev/null | /usr/bin/grep -q '"localOnly"'; then
  echo "已有房间在运行。请回到原来的房主页，重复打开会接管房间。"
  echo "http://127.0.0.1:$PORT"
  exit 0
fi
echo '请保留这个窗口。聚会结束后，在这里按 Control + C 关闭房间。'
node server.cjs "$@" &
party_pid=$!
trap 'kill $party_pid 2>/dev/null || true' EXIT
# The first local media conversion can exceed the old seven-second launch window.
while true; do
  kill -0 "$party_pid" 2>/dev/null || exit 1
  if /usr/bin/curl -fsS --max-time 1 "http://127.0.0.1:$PORT/" >/dev/null 2>&1; then
    if [[ -z "$GAME_NIGHT_NO_OPEN" ]]; then /usr/bin/open "http://127.0.0.1:$PORT/"; fi
    break
  fi
  sleep .2
done
wait $party_pid
