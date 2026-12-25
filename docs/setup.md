# party-on · 安装与曲库管理

[返回游玩手册](../README.md) · [主持人指南](host-guide.md)

只需在房主电脑上安装一次。玩家用手机浏览器加入，不用安装应用或注册账号。不同聚会各自在一台电脑上开房，使用各自的入场二维码。

## 首次安装

先在电脑上安装 [Node.js 22 或更新版本](https://nodejs.org/)。首次安装依赖需要联网。

### macOS

[下载项目压缩包](https://github.com/Lei-Duan/Party-On/archive/refs/heads/main.zip)，解压后双击「开始游戏.command」。启动器会安装缺少的依赖并打开房主页面。聚会期间请保持启动窗口运行。

### 命令行

已安装 Git 的电脑可以在终端运行以下命令。

```sh
git clone https://github.com/Lei-Duan/Party-On.git
cd Party-On
npm ci --omit=dev --ignore-scripts
npm start
```

启动后，在房主电脑打开 [游戏大厅](http://127.0.0.1:4286/)。下次只需在项目目录运行 `npm start`。

<details>
<summary>使用 Codex 或 Claude Code 安装</summary>

将下面的说明交给能访问房主电脑终端的助手。

> 请从 https://github.com/Lei-Duan/Party-On 安装并启动 party-on。检查 Node.js 版本至少为 22，在本机项目目录运行 npm ci --omit=dev --ignore-scripts 和 npm start，保留服务进程。用本机浏览器打开 http://127.0.0.1:4286/ 。如果已有房间在运行就复用，别重复接管。只用同一局域网，不开公网隧道，不上传我的文件。

</details>

## 开房与关闭

1. 电脑只保留一个房主标签页，第二个房主标签页会接管房间。手机连接与电脑相同的可信 Wi-Fi。
2. 在电脑上点「加入房间」，用手机扫屏幕上的二维码。若连接失败，参见[现场故障处理](host-guide.md#现场故障处理)。
3. 聚会结束时，先核对总榜，再回到启动窗口按 Ctrl+C 关闭房间。比赛记录保存在当前浏览器，不会自动同步到其他电脑。

## 准备 A 歌 B 调的曲库

公开版附带 [33 首钢琴伴奏和同步唱词](../starter/README.md)。点大厅的「派对曲库」即可试听。直接使用内置曲库无需安装音频工具。

自选曲库只需准备一份，手机会按需播放对应片段。请只导入有权使用的录音和歌词，并将私人素材保留在本机的 `media/` 目录。分享游戏时，请发送公开仓库链接。

### 首次启动时从本地合集生成曲库

首次启动前，房主可以将一份带曲目清单的本地音频或视频放进 [imports/](../imports/README.md)。请只放一份。电脑需安装 FFmpeg 和 ffprobe，手机无需导入。启动时程序会校验音轨、切分歌曲并保留歌词时间轴。已有的个人曲库不会被覆盖。

将一份内含 `songbook` 的合集放入后，双击「开始游戏.command」或运行 `npm start` 即可。保留窗口，等待全部曲目处理完毕。以后启动直接读取 `media/`。如果是旧版合集，可将配套的 `collection.songbook.json` 或 `完整文件名.songbook.json` 放在同一目录。没有时间轴的普通录音请使用下方的「导入个人选段」。

也可以直接指定电脑上的文件，无需复制到项目内。

```sh
npm run init:media -- "/path/to/collection.m4a"
```

导入只在本机进行。未找到文件时，游戏照常使用内置曲库。音轨与清单不匹配、文件不完整或选段失败时，启动窗口会提示原因。修复后重新启动即可，不会写入半成品。

### 在另一台电脑恢复本地曲库

把备份中的 `media/` 文件夹放在项目根目录，与 `server.cjs` 同级。如果已有个人曲库，先备份原目录，避免覆盖自己的选段。解压后确认文件只嵌套一层。

```text
Party-On/
├── server.cjs
├── starter/            仓库随附的内置曲库
└── media/              房主本机的个人曲库
    ├── manifest.json   曲目、时长、歌词时间轴和音频文件编号
    ├── inventory.json  曲库页的匹配和检查状态
    └── <blob>.m4a      文件名与各曲目的 blob 字段对应
```

保留成套的清单和音频文件。播放器按清单中的编号查找录音，仅复制按歌名命名的文件无法完成关联。回到大厅重新打开游戏即可重新读取曲库。手机无需复制文件，个人曲库目录默认由 Git 忽略。

### 导入个人选段

导入需要 FFmpeg 和 ffprobe。下列启动器适用于 macOS。

1. 双击「批量整理曲库.command」，选择本地文件夹或 RAR。工具按 141 首候选清单匹配，逐首处理命中的文件。中断后可选择同一来源继续。
2. 在「派对曲库」点「刷新曲库」，试听标为待检查的选段。新导入的歌曲默认截取 30 秒。手动选段时可调整为 30–60 秒，已保存的片段保留原时长。程序根据音频重复和能量推测副歌，可能截在半句或间奏。
3. 需要调整时，点「手动选段」，配合同版 LRC 试听并导出进度。双击「导入曲库.command」，选择同一个文件夹和导出的 JSON 文件。
4. 回大厅重新打开「A 歌 B 调 2.0」。个人曲库有至少 24 首可播放歌曲时，游戏优先使用个人曲库。正式开始前请暂停电脑试听。

工具优先使用同版时间戳，缺词时尝试在本机转写。♪ 表示识别留白。没有可用的本地模型时，程序会尝试苹果设备端的中文语音识别，需要相应语言、命令行开发工具和语音识别权限。也可以提供同版 LRC 再重试。

<details>
<summary>文件格式与命令行导入</summary>

电脑只保存一套选段。导入工具检查实际音频流，将选中的部分转换为 AAC-LC、44.1 kHz、双声道、约 128 kbps 的 M4A 文件。原始文件不变。141 首约占 68–135 MB，另有少量封装及歌词数据。WAVN 仅为候选后缀，须能被浏览器和 FFmpeg 正常解码。下载未完成、受限或无法解析的文件不进入正式游戏。

手机通过限时地址读取当前片段，支持断点播放。歌词来自本地文件或本机转写。

在项目根目录按需执行相应命令。第一条批量匹配文件，第二条读取手动选段进度。

```sh
node automation/batch.cjs "/path/to/music"
node prepare.cjs "/path/to/music" "/path/to/party-on-141-progress.json"
```

</details>

## 可选的开发验证

在项目根目录安装完整依赖，使用 Google Chrome 或通过 `BROWSER_PATH` 指定 Chromium。下列测试在临时本地房间运行。

```sh
npm ci
npm test
npm run check
```

- 用 `npm run check:media` 验证接力中的播放、切歌、歌词同步和停播。设置 `PHONES=14` 可以模拟满员场次。耳机隔音、实际音量和蓝牙延迟仍需用现场设备确认。
- 用下列命令逐首验证内置曲库。要检查个人曲库，将 `GNMEDIA` 改为本机选段目录，其中应包含 `manifest.json`、`inventory.json` 和对应的 M4A 文件。

```sh
GNMEDIA="$PWD/starter" node -r ./tests/env.cjs tests/library-playback.cjs
```

检查结果中的 `played` 和 `seekAndHighlight` 应与 `tracks` 一致。该检查验证播放、跳转和歌词高亮，歌词准确性和副歌位置仍需试听确认。
