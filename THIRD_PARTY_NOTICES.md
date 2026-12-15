# Third-Party Open-Source Notices & Acknowledgements
# オープンソース謝辞・サードパーティライセンス一覧 ／ 开源组件致谢清单

GUGUGAGAVJ / ググガガVJ is built on the shoulders of many outstanding open-source projects.
We extend our sincere gratitude to all authors, maintainers, and contributors of the following software.

本ソフトウェアは、数多くの素晴らしいオープンソースプロジェクトの恩恵を受けて構築されています。開発者・メンテナ・コントリビューターの皆さまに心より感謝いたします。

本软件基于众多优秀的开源项目构建，谨向以下开源项目的作者、维护者与社区贡献者致以诚挚感谢。

---

## 1. Runtime Framework & UI Libraries / ランタイム・UI ライブラリ / 运行时与界面库

| Project | Version | License | Source / Homepage | Role in GUGUGAGAVJ |
| :--- | :--- | :--- | :--- | :--- |
| **Electron** | `33.4.11` | MIT | https://github.com/electron/electron | Cross-platform desktop runtime (Chromium + Node.js) |
| **React** & **ReactDOM** | `18.3.1` | MIT | https://github.com/facebook/react | Declarative UI framework |
| **Zustand** | `5.1.0` | MIT | https://github.com/pmndrs/zustand | Lightweight state management |
| **i18next** | `23.16.8` | MIT | https://github.com/i18next/i18next | Internationalization framework (ZH / JA / EN) |
| **react-i18next** | `15.7.4` | MIT | https://github.com/i18next/react-i18next | React bindings for i18next |
| **Lucide React** | `0.454.0` | ISC | https://github.com/lucide-icons/lucide | Vector UI icon set |
| **hls.js** | `1.7.5` | Apache-2.0 | https://github.com/video-dev/hls.js | HTTP Live Streaming playback support |

---

## 2. DJ Hardware & Audio Recognition / DJ 機材連携・楽曲認識 / DJ 硬件联动与听歌识曲

| Project | Version | License | Source / Homepage | Role in GUGUGAGAVJ |
| :--- | :--- | :--- | :--- | :--- |
| **prolink-connect** | `0.11.0` | MIT | https://github.com/EvanPurkhiser/prolink-connect | Pioneer DJ / AlphaTheta Pro DJ Link LAN integration (CDJ/DJM metadata, BPM, Beat Grid, On-Air) |
| **ShazamIO** (`shazamio` / `shazamio-core`) | latest | MIT | https://github.com/shazamio/ShazamIO | Audio fingerprinting & track recognition worker (`shazam_recognize`) |
| **Koffi** | `3.5.0` | MIT | https://github.com/Koromix/koffi | Zero-dependency C FFI for MIT Everything SDK `WM_COPYDATA` IPC on Windows |
| **Everything SDK IPC Protocol** | — | MIT | https://www.voidtools.com/support/everything/sdk/ | Windows `WM_COPYDATA` IPC message protocol for instant local video lookup (no closed-source binaries bundled) |
| **Fuse.js** | `7.5.0` | Apache-2.0 | https://github.com/krisk/Fuse | Lightweight fuzzy similarity ranking for local video candidates |

---

## 3. Media Engines & Codec Tools / メディア処理・コーデック / 音视频处理与解码组件

| Project | Version | License | Source / Homepage | Role in GUGUGAGAVJ |
| :--- | :--- | :--- | :--- | :--- |
| **FFmpeg** | — | LGPL-2.1+ / GPL-3.0 | https://ffmpeg.org/ | Local media remuxing, container compatibility, and audio/video decoding |
| **ffmpeg-static** | `5.3.0` | GPL-3.0-or-later | https://github.com/eugeneware/ffmpeg-static | Static FFmpeg binaries for local MKV/AVI/MOV/FLV/TS remuxing & DASH merging |
| **nwjs-ffmpeg-prebuilt** | `0.93.0` | LGPL / GPL (Chromium FFmpeg) | https://github.com/nwjs-ffmpeg-prebuilt/nwjs-ffmpeg-prebuilt | Prebuilt Chromium H.264/AAC `ffmpeg.dll` / `libffmpeg.dylib` for Electron media playback |
| **yt-dlp** | latest | The Unlicense | https://github.com/yt-dlp/yt-dlp | External media URL resolver |

---

## 4. Build, Styling & Packaging Tools / ビルド・スタイル・パッケージング / 构建与打包工具

| Project | Version | License | Source / Homepage | Role in GUGUGAGAVJ |
| :--- | :--- | :--- | :--- | :--- |
| **TypeScript** | `5.9.3` | Apache-2.0 | https://github.com/microsoft/TypeScript | Static type checking & compilation |
| **Vite** | `5.4.21` | MIT | https://github.com/vitejs/vite | Frontend bundler & dev server |
| **@vitejs/plugin-react** | `4.7.0` | MIT | https://github.com/vitejs/vite-plugin-react | React Fast Refresh & JSX transform for Vite |
| **vite-plugin-electron** | `0.28.8` | MIT | https://github.com/electron-vite/vite-plugin-electron | Electron main/preload bundling in Vite |
| **vite-plugin-electron-renderer** | `0.14.7` | MIT | https://github.com/electron-vite/vite-plugin-electron-renderer | Electron renderer integration for Vite |
| **electron-builder** | `25.1.8` | MIT | https://github.com/electron-userland/electron-builder | Windows & macOS application packaging |
| **Tailwind CSS** | `3.4.19` | MIT | https://github.com/tailwindlabs/tailwindcss | Utility-first CSS styling |
| **PostCSS** | `8.5.35` | MIT | https://github.com/postcss/postcss | CSS transformation pipeline |
| **Autoprefixer** | `10.7.1` | MIT | https://github.com/postcss/autoprefixer | Vendor CSS prefixing |
| **rcedit** | `5.0.2` | MIT | https://github.com/electron/node-rcedit | Windows executable icon & metadata embedding |
| **PyInstaller** | latest | GPL-2.0-or-later (with Bootloader Exception) | https://github.com/pyinstaller/pyinstaller | Packaging standalone Python-free `shazam_recognize` binary |
| **DefinitelyTyped** (`@types/node`, `@types/react`, `@types/react-dom`) | — | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped | TypeScript type definitions |

---

## 5. License Terms of Third-Party Components

Each third-party component listed above remains subject to its own respective open-source license and copyright notice. Full license texts for npm dependencies are included in their respective packages, and upstream source code for GPL/LGPL components (such as FFmpeg / `ffmpeg-static` / `nwjs-ffmpeg-prebuilt`) is publicly available from their official repositories linked above.

---

## 6. Trademark Notice / 商標について / 商标声明

- **EN**: YouTube, Bilibili, Shazam, Apple, macOS, Windows, Pioneer DJ, AlphaTheta, Pro DJ Link, KORG, AKAI, and Numark are registered trademarks or trademarks of their respective owners. GUGUGAGAVJ is an independent, unofficial non-commercial project and is not affiliated with, sponsored by, or endorsed by any of the above companies.
- **JA**: YouTube、Bilibili、Shazam、Apple、macOS、Windows、Pioneer DJ、AlphaTheta、Pro DJ Link、KORG、AKAI、Numark 等の名称およびロゴは各社の商標または登録商標です。本プロジェクトは独立した非公式の非商用プロジェクトであり、上記各社とは一切関係ありません。
- **ZH**: 文中提及的 YouTube、Bilibili、Shazam、Apple、macOS、Windows、Pioneer DJ、AlphaTheta、Pro DJ Link、KORG、AKAI、Numark 等商标与品牌名称均归各自权利人所有。本项目为独立、非官方、非商用项目，与上述公司无任何隶属、赞助或合作关系。
