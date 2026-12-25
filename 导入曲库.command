#!/bin/zsh
set -e
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v ffmpeg >/dev/null || ! command -v ffprobe >/dev/null; then
  echo '需要安装 FFmpeg 和 ffprobe，才能裁剪你选定的本地文件。'
  exit 1
fi
echo '先在音乐准备间选择本地歌曲与同版 LRC，试听、确认选段并导出曲库进度。'
echo '这次只会导入已确认的片段。请在开局前执行。'
sourceFolder=$(/usr/bin/osascript -e 'POSIX path of (choose folder with prompt "选择本次允许读取的歌曲与 LRC 文件夹")')
progressFile=$(/usr/bin/osascript -e 'POSIX path of (choose file with prompt "选择准备间导出的 GameNight-141-progress.json")')
node prepare.cjs "$sourceFolder" "$progressFile"
