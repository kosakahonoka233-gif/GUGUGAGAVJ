<div align="center">
  <img src="public/app-icon.png" width="96" height="96" alt="GUGUGAGAVJ Icon" />
  <h1>GUGUGAGAVJ / ググガガVJ</h1>
  <p><strong>轻量级 · 高性能 · 中/日/英三语专业实时 VJ 视觉混音演出桌面软件</strong></p>
  <p>Lightweight, GPU-Accelerated Trilingual (简体中文 / 日本語 / English) Live VJ Mixing Studio — built for Anisong / Club VJing</p>
  <p>
    <a href="./README.ja.md"><strong>日本語 README はこちら</strong></a> ·
    <a href="./CHANGELOG.md">更新日志 (中文)</a> ·
    <a href="./CHANGELOG.ja.md">更新履歴 (日本語)</a> ·
    <a href="https://github.com/kosakahonoka233-gif/GUGUGAGAVJ/releases/latest">Windows 免安装版下载</a>
  </p>
  <p>
    <code>Electron 33</code> · <code>React 18</code> · <code>TypeScript</code> · <code>WebGL 2.0 (GLSL ES 3.00)</code> · <code>Web Audio API</code> · <code>Web MIDI</code> · <code>Pro DJ Link</code> · <code>ShazamIO</code>
  </p>
</div>

---

## 核心功能一览 / Key Features / 主な機能

### 1. 四通道零拷贝 WebGL 2.0 实时合成引擎
- **2-Deck / 4-Deck 无缝视图切换**：支持 4 路独立视频输入通道（`Deck A / B / C / D`），切换 2 通道与 4 通道视图时后台视频不中断、不掉帧。
- **任意四轨道交叉推子（4-Deck Bus Crossfader）**：左右总线可自由指定任意通道组合（如 `A↔B`、`B↔C`、`C↔D`、`D↔A` 等），自动防遮挡、平滑无缝衔接；转场特效选择与一键自动转场分离。
- **4 种 GPU 转场特效**：淡入淡出（Fade）、划像（Wipe）、故障风（Glitch）、缩放冲击（Zoom Blur）。
- **6 种混合模式**：Normal、Add（线性减淡）、Multiply（正片叠底）、Screen（滤色）、Difference（差值）、Exclusion（排除）。
- **独立几何变换与四边裁剪**：每轨支持缩放、X/Y 位移、旋转、上下左右四边裁剪（快速裁去视频黑边或字幕条）。
- **实时 GPU 滤镜库（通道 FX + 主输出 Master FX）**：色差分离（RGB Split）、万花筒（Kaleidoscope）、边缘发光（Sobel Edge）、像素化（Mosaic）、反相（Invert）、频闪（Strobe）、色调 / 饱和度 / 对比度调节。
- **7 种多屏输出布局预设**：自由混音、左右分屏（支持 `A/B` `A/D` `B/C` `C/D` 配对）、上下分屏、四宫格 2×2、画中画 PiP、三联屏、四联竖屏。
- **一键无边框全屏外接大屏输出（External Projector Output）**：自动识别副屏/投影仪，支持选择指定显示器与输出源（`PGM` 或直出单轨 `A/B/C/D`），`Esc` 键关闭；预览与外接大屏采用统一的 **1920×1080 虚拟舞台坐标系**，1:1 像素级所见即所得。

### 2. 全格式本地视频 + YouTube / Bilibili 直链硬解流媒体
- **本地视频全兼容**：MP4 / WebM / M4V 走 Chromium 原生 H.264/AAC 硬件解码；MKV / AVI / MOV / FLV / TS 自动通过内置 `ffmpeg-static` 实时零转码流式封装（Remuxing to Fragmented MP4）。
- **YouTube / Bilibili 一键直链解析**：
  - 点击「解析」时留空自动读取剪贴板链接，自动优先抓取 1080p H.264 + AAC 流并内置 B站 `Referer` / `User-Agent` 防盗链处理。
  - 内置后台 SSD 零转码缓存 + 断流静默自动重连，确保 Club 现场循环播放与精准拖拽进度条不黑屏、不中断。
  - **流媒体 Cookies 认证中心**：支持 Firefox 一键自动同步、Chrome/Edge 粘贴或导入导出 `cookies.txt` 以及内置登录窗口，顶部实时指示 Cookie 读取状态。
  - **后台网页/窗口采集兜底（Web Capture）**：针对极少数直播/加密页面提供无窗口离屏实时采集。

### 3. 动漫歌（Anisong）专属 Shazam 听歌识曲悬浮窗
- **按需呼出置顶小窗**：启动主软件时不自动打开，点击顶栏 `Shazam` 按钮呼出。
- **Club 实战收音优化**：内置 12 秒完整指纹采样 + 4.5 秒热门曲秒出早停、自动 AGC / 手动增益（0.2x–12x）调节、对数 dB 电平表，以及识曲期间自动静音本软件播放音防串音。
- **二次元 / 2.5 次元精准视频检索与排序**：
  - 结合日语维基百科消歧义检索原动画作品名、季数与英文/中文译名，原生零子进程 HTTPS 直连 YouTube + Bilibili 双平台搜索（**零 CPU 尖峰，不卡顿前台正在播放的视频**）。
  - 自动剔除 AI 标签、翻唱/翻弹、手书、音游谱面、跨番混剪与错误季度视频；按内容质量跨平台混合排序（5 YT + 5 B站）：**无字幕 NCOP/NCED ＞ 原动画 OP/ED/插入歌/官方 MV ＞ 2.5次元真人演唱会 Cut（Love Live / BanG Dream / 赛马娘 / 偶像大师等） ＞ 动画 PV ＞ MAD**。
  - 一键导入 `Deck A / B / C / D`，自动携带原曲标题、艺人及高清封面。

### 4. Pioneer DJ / AlphaTheta Pro DJ Link 局域网直连
- **以太网直连 CDJ / XDJ / DJM**：自动扫描并高亮 `169.254.x.x` Link-Local 有线网卡，支持自动分配空闲虚拟 CDJ ID（默认 ID 5，兼容 CDJ-2000NXS2 4 台与 CDJ-3000 6 台上限）及被动只读监听模式。
- **零延迟曲目与节拍同步**：实时显示 CDJ 1–4 曲目名、艺人、高清专辑封面、精确 BPM、4 拍 Beat Grid 指示灯、On-Air 红圈及推子位置，DJ 未推推子前即可提前看到 `NEXT CUE` 预备曲目并一键跳转 Shazam 搜动画视频。
- **双模智能曲目感知切换**：CDJ 处于 On-Air 时自动接管数据源并暂停 Shazam 后台识曲；网线断开时无缝回退至主播放轨道 / Shazam 与实时低频节拍检测。
- **三大 VJ 现场联动**：
  1. **Now Playing 磨砂玻璃卡片**：默认自动跟随当前主要播放轨道（Mix 模式以占比 > 50% 为主），支持 **双击/点击铅笔手动修改曲名与艺人**、**默认 50% 磨砂透明度自由调节**、浅/深色调切换、隐藏、自由拖动与缩放，与外接大屏 1:1 像素对齐。
  2. **Beat-Sync GPU Shader 特效**：将 CDJ Beat Grid 脉冲直接注入 WebGL Shader（缩放冲击 / 色差脉冲 / 节拍频闪），完全不受 DJ 抽低音或滤波影响。
  3. **可选 On-Air 自动切画面**：CDJ 1–4 变为 On-Air 时平滑推送交叉推子至通道 A–D。
- **内置无硬件虚拟 CDJ-3000 + DJM-A9 演练测试台**：无实体机器也能完整测试所有联动效果。

### 5. 独立多图片 / 透明 PNG 图层悬浮窗
- **按钮位于主监视器「黑场」旁**：点击即弹出独立置顶悬浮管理窗（与 Shazam 一致，不占用视频通道）。
- **多图多图层叠层管理**：支持一次拖拽或导入多张透明 PNG / GIF / WebP / JPG / SVG，保留原生宽高比与无黑边抗锯齿透明通道；支持逐层显示/隐藏、层级上下排序、透明度、缩放、旋转与混合模式（Normal / Screen / Add / Multiply / Difference），可在浮窗或主监视器上直接拖动/滚轮缩放，实时 1:1 同步至外接大屏。

### 6. Web MIDI 硬件控制器与一键学习（MIDI Learn）
- **多设备 USB 热插拔** + **双向 LED 灯效同步**（软件内 Cue/静音/特效状态自动回传 `127/0` 点亮或熄灭硬件按键灯）。
- **内置 4 套出厂自动匹配预设**：`KORG nanoKONTROL2`、`AKAI MIDImix`、`Numark DJ2GO2 Touch`（支持相对编码器精细搓动进度条）、`AKAI LPD8`（8 个 Momentary 瞬时特效打击垫 + 8 旋钮）。
- **一键 MIDI Learn**：开启后点击界面任意推子/按钮再拨动硬件即可实时绑定，支持自定义 JSON 导出与导入，并内置无硬件虚拟 MIDI 模拟器。

### 7. 多声卡 CUE 耳机监听、三语界面与轻薄本性能优化
- **多声卡音频路由**：基于 Web Audio API `setSinkId()`，支持分别指定「主输出 (PA)」与「耳机监听 (CUE)」声卡，实现台下耳机预听、台上大屏只出主混音。
- **Neumorphism 暗黑/明亮主题 + 中/日/英三语无缝切换**：默认跟随系统主题，内置自然地道的简体中文 / 日本語 / English 界面与中/日文双语 PDF 说明书。
- **轻薄本低占用优化**：`1080p60 演出模式` / `720p30 省电模式` 一键切换，后台不可见且静音通道自动智能休眠降帧，后台解析/识曲子进程低优先级调度，16GB 轻薄本实测内存约 410 MB。

---

## 技术架构 / Tech Stack

| 层级 | 技术方案 |
| :--- | :--- |
| 桌面端框架 | Electron 33 + Vite 5 + React 18 + TypeScript + Tailwind CSS |
| GPU 渲染引擎 | 自定义 WebGL 2.0 (`#version 300 es`) 双 Pass 合成与滤镜管线 |
| 流媒体与解码 | Chromium 硬件解码（自定义 H.264/AAC `ffmpeg.dll`）+ `ffmpeg-static` + `yt-dlp` + `hls.js` |
| 音频路由 | Web Audio API（主 PA 总线 + 独立 `MediaStreamDestination` CUE 监听总线） |
| 听歌识曲与检索 | 独立免 Python `shazamio` 可执行引擎 + 原生 HTTPS YouTube/Bilibili 检索 + 日语维基消歧义 |
| DJ 设备直连 | `prolink-connect` + 纯 TS 内存 `MetadataORM` 垫片（零原生 C++ 编译依赖） |
| 硬件控制 | 原生 Web MIDI API (`navigator.requestMIDIAccess`) + 4 套出厂 JSON 预设 |

---

## 快速开发与打包 / Development & Build

### 环境依赖
- **Node.js 20+ LTS**
- 如需打包 Windows 完整绿色免安装版，请在本地放置以下二进制至对应目录（不纳入 Git 源码仓库）：
  - `bin/yt-dlp.exe`（[yt-dlp Releases](https://github.com/yt-dlp/yt-dlp/releases)）
  - `bin/shazam_recognize.exe`（可由 `bin/shazam_recognize.py` 通过 PyInstaller 打包生成，开发环境也可直接调用 Python 3 + `shazamio`）
  - `build/ffmpeg-win-x64/ffmpeg.dll`（支持 H.264/AAC 的 Chromium `ffmpeg.dll`）

### 启动开发模式
```bash
npm install --ignore-scripts
npm run dev
```

### 类型检查与生产打包
```bash
npm run typecheck
npm run build:electron
```

> 详细更新记录与 Bug 修复列表请查阅 **[CHANGELOG.md](./CHANGELOG.md)**。
> 中文 / 日本語 图文说明书源码位于 `docs/manual-zh.html` 与 `docs/manual-ja.html`。
