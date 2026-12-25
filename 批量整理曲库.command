#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v ffmpeg >/dev/null || ! command -v ffprobe >/dev/null; then
  echo '需要先安装 FFmpeg 和 ffprobe。'
  exit 1
fi
sourcePath="${1:-}"
if [[ -z "$sourcePath" ]]; then
  sourcePath=$(/usr/bin/osascript <<'APPLESCRIPT'
set sources to choose from list {"歌曲文件夹","RAR 压缩包"} with title "派对曲库" with prompt "选择你允许读取的本地歌曲来源。只整理清单命中的歌曲。" default items {"歌曲文件夹"}
if sources is false then return ""
if item 1 of sources is "歌曲文件夹" then
  return POSIX path of (choose folder with prompt "选择音乐文件夹，可含同步歌词和子目录")
end if
return POSIX path of (choose file with prompt "选择一个本地 RAR 压缩包")
APPLESCRIPT
)
fi
[[ -n "$sourcePath" ]] || exit 0
echo '按歌名和歌手筛选，每次只处理一首。保留已确认的手动选段，原始文件不变。'
node automation/batch.cjs "$sourcePath"
echo '请在派对曲库中点「刷新曲库」，重新打开 A 歌 B 调即可使用。'
