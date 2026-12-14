# Changelog / 版本更新日志

> 日本語版の更新履歴はこちら → **[CHANGELOG.ja.md](./CHANGELOG.ja.md)**

All notable changes, new features, and bug fixes for **GUGUGAGAVJ / ググガガVJ** are documented in this file.

---

## [v1.1.0] - 2026-12-14

### 新增功能 (Added)
- **Pioneer DJ / AlphaTheta Pro DJ Link 局域网直连监听**：
  - 集成 `prolink-connect` 与纯 TypeScript 内存 `MetadataORM` 垫片（免 C++ `node-gyp` 编译，完整兼容 Rekordbox `localdb`/`remotedb`）。
  - 自动扫描本地 IPv4 网卡并优先高亮 `169.254.x.x` Link-Local 有线网卡，支持自定义虚拟 CDJ ID（默认自动空闲槽 ID 5，兼顾 CDJ-2000NXS2 4 台与 CDJ-3000 6 台上限）及被动只读（Passive）模式。
  - 顶栏新增紧凑型 `[LINK: ON/OFF/SIM]` 状态指示灯与折叠式 CDJ 1–4 监视面板，实时展示曲目名、艺人、高清专辑封面、BPM、4 拍 Beat Grid LED、On-Air 红圈、DJM 推子位置与 `NEXT CUE` 预备曲目提示（支持一键跳转 Shazam 搜动画视频）。
  - 构建 `TrackSenseManager` 双模曲目感知切换引擎：CDJ On-Air 时自动接管并暂停 Shazam 后台识曲；断开时无缝回退至主播放轨道 / Shazam 与实时低频音频节拍检测。
  - **Beat-Sync GPU Shader 节拍特效**：将 Pro DJ Link 精确 Beat Grid 直接接入 WebGL 2.0 后处理管线，驱动缩放冲击（Zoom Punch）、色差脉冲（RGB Pulse）与节拍频闪（Beat Strobe），完全不受现场 DJ 抽低音或滤波影响。
  - 新增可选「**On-Air 自动切画面**」开关（CDJ 1–4 对应平滑推动软件通道 A–D）。
  - 内置**无硬件虚拟 CDJ-3000 + DJM-A9 测试演练台**，无实体 CDJ 即可模拟切歌、On-Air 切换与变速测试。
- **磨砂玻璃 Now Playing 动态卡片（1:1 预览/大屏像素级同步）**：
  - 主预览与外接大屏统一使用 1920×1080 虚拟舞台坐标等比缩放，解决双屏卡片大小、位置与模糊效果不一致问题。
  - 默认自动跟随当前主要播放轨道（Mix 模式下以交叉推子占比 **> 50%** 的主轨为准，单轨直出与多分屏自动匹配主视频轨）；去掉冗余 `SHAZAM` 标签。
  - 支持在主监视器内自由拖动位置、拖动右下角/滚轮缩放、双击或点铅笔原地手动修改曲名与艺人（按轨道持久化记忆）、一键隐藏/显示。
  - 标题栏新增「**Now Playing 设定**」弹窗，支持调节**磨砂透明度（5%–100%，默认 50%）**、缩放比例与玻璃色调（跟随主题 / 浅色 / 深色）。
- **独立多图片 / 透明 PNG 图层悬浮窗**：
  - 在主监视器「黑场」按钮旁新增「**图片图层**」按钮，点击呼出独立置顶悬浮管理窗（与 Shazam 交互一致，完全不占用视频轨道）。
  - 支持批量拖拽/导入多张透明 PNG / GIF / WebP / JPG / SVG，支持多图层上下排序、逐层显示/隐藏、透明度、缩放、旋转、混合模式（Normal / Screen / Add / Multiply / Difference），可在浮窗或主监视器上直接拖动与缩放，实时 1:1 同步至外接大屏。
  - WebGL2 升级透明 PNG 预乘 Alpha 去黑边与原生宽高比防拉伸校正。
- **界面精简与视频向聚焦**：
  - 移除通道抽屉内的 3 段音频 EQ 面板（聚焦视频 VJ 演出，按钮精简为 `FX`）。

### 修复与性能优化 (Fixed & Improved)
- **修复笔记本听歌识曲 / 搜索视频时前台视频卡顿**：
  - YouTube 视频检索由并行启动 3 个 23 MB `yt-dlp.exe`（PyInstaller 自解压导致 CPU 与 Defender 尖峰）重构为**零子进程原生 Node HTTPS `ytInitialData` 解析**（实测 < 1% CPU，速度提升 3 倍，约 1.9 秒返回 10 条结果）。
  - 后台 `shazam_recognize.exe`、`yt-dlp.exe` 与 SSD 缓存 `ffmpeg` 设为 `PRIORITY_BELOW_NORMAL` 低优先级调度，WAV 写盘改为异步非阻塞，确保前台视频硬解与本地流媒体服务全程零卡顿。
- **修复四轨道切换（尤其是 `D → A`）偶发无反应 Bug**：
  - `setCrossfaderDecks` 与 `setCrossfader` 自动清理所有非当前推子对的全屏不透明 `Normal` 遮挡视频轨（同时保留透明 PNG 图层），防止离场轨道盖住新切换画面。
  - 点击左右通道按钮或手动拖动推子时立即中断未结束的自动转场动画；2 通道视图隐藏 C/D 轨时改用离屏定位而非 `display: none`，并在轨道恢复可见时强制刷新 GPU 纹理与唤醒休眠解码器。
- **修复无线网卡误识别为有线 LAN**：修正网卡匹配正则，避免 `WLAN` 命中 `lan` 子串。
- **修复中日文压缩包文件名编码**：改用 UTF-8 ZIP 打包，确保中文与日文 PDF 说明书在任意系统区域设置下解压均不乱码。

---

## [v1.0.0] - 2026-12-13

### 初始正式版核心功能 (Initial Release)
- **WebGL 2.0 四通道实时合成引擎**：2-Deck / 4-Deck 无缝切换、6 种混合模式、几何变换与四边裁剪、4 种转场特效（Fade / Wipe / Glitch / Zoom Blur）、通道与主输出 9 项 GPU 滤镜、7 种多屏布局预设、一键全屏外接大屏输出及输出源独立选择（`PGM / A / B / C / D`）。
- **全格式本地视频与在线流媒体解析**：原生硬解 MP4/WebM + 内置 FFmpeg 实时零转码流式封装 MKV/AVI/MOV/FLV；集成 `yt-dlp` 实现 YouTube / Bilibili 1080p H.264 稳定流解析、后台 SSD 缓存、剪贴板自动读取与 Cookies 一键同步（Firefox 同步 / 导入导出 / 内置登录）。
- **动漫歌（Anisong）专属 Shazam 听歌识曲悬浮窗**：
  - 打包独立免 Python 的 `shazam_recognize.exe`，实现 12 秒完整采样 + 4.5 秒早停、自动 AGC / 手动增益调节与防串音自动静音。
  - 结合日语维基百科消歧义（防同名曲跨番串台与错季），YouTube + Bilibili 双平台各取 5 条按内容质量混排（NCOP/NCED ＞ 原动画 OP/ED/MV ＞ 2.5次元真人演唱会 Cut ＞ PV ＞ MAD），强力过滤 AI 标签、翻唱/翻弹、手书与音游谱面。
- **Web MIDI 硬件控制器与一键学习**：支持多台 USB MIDI 热插拔、4 套出厂自动匹配预设（`KORG nanoKONTROL2`、`AKAI MIDImix`、`Numark DJ2GO2 Touch`、`AKAI LPD8`）、一键 MIDI Learn、自定义 JSON 导入导出、双向 LED 指示灯同步与虚拟 MIDI 测试器。
- **多声卡 CUE 耳机预监听**：基于 Web Audio API `setSinkId()` 分离舞台主输出与耳机监听设备。
- **Neumorphism UI、品牌图标与三语国际化**：支持自动跟随系统的明暗主题切换、高清企鹅应用图标、简体中文 / 自然地道日本語 / English 三语界面及中/日文 PDF 使用说明书。

### v1.0 开发期关键修复摘要 (Key Fixes during v1.0)
- 替换内置开源 `ffmpeg.dll` 为支持 H.264/AAC 的完整构建，彻底解决 Bilibili 只有声音无画面及 YouTube 拖动进度条黑屏/回跳 0:00 问题。
- 修复在线流长时间播放中途掉帧/过期报错：引入后台 SSD 缓存与无感自动重连（WebGL 保持末帧不黑屏）。
- 修复特殊符号曲名（如 `☆ ♪ !`）无法检索及冷门/角色歌/C/W 曲识别率低问题；补齐 2.5 次元真人 Live 演唱会影像优先级。
- 修复多处窄屏工具栏换行遮挡与日语界面/说明书机翻表达，确保 1120px 窗口下单行整洁展示。
