# 更新履歴 / Changelog

**ググガガVJ / GUGUGAGAVJ** の各バージョンで追加された機能と修正した不具合をまとめています（前半：日本語 ／ 後半：简体中文）。

---

## [v1.3.2] - 2026-12-20

### 🇯🇵 日本語
- **新機能：ユーザーカスタムフィルター＆トランジション工房（ISF / GLSL / GL Transitions / Luma・透過動画）を追加**
  - **カスタムフィルター（ISF `.fs` / GLSL `.glsl`）**：マスター後処理に最大 3 つまで重ね掛け可能。ISF の `INPUTS` からスライダー／トグル／カラーピッカーを自動生成し、そのまま **MIDI Learn** ＆双方向 LED に対応。前フレーム参照の `uPrevTex`（時間残像フィードバック）も按需対応。
  - **シェーダートランジション（GL Transitions `.glsl`）**：`gl-transitions.com` 準拠のシェーダーをインポート・編集でき、クロスフェーダー・オート切替・MIDI 操作と連動。
  - **動画トランジション（Luma Matte / Alpha Stinger）**：白黒ルママット動画（`.mp4` / `.mov`）や透過 WebM（VP8 / VP9 Alpha）スティンガーを読み込んでそのまま切替可能（ぼかし幅・白黒反転・切替タイミング調整対応）。
  - **内蔵サンプル4種＆AIプロンプトコピー**：`CRT Retro`、`Manga Halftone`、`Water Ripple`、`Cyber Blinds` を同梱。行番号付きリアルタイムコンパイル検証・エクスポート・ワンクリック「AI用プロンプトをコピー」機能を搭載。
  - **安全設計＆高速起動維持**：起動時のカスタムシェーダー事前コンパイルなし（約 0.3 秒起動維持）、無限ループ防止ガード、エラー時の自動バイパス（本番画面の暗転防止）、緊急 **`すべてOFF`** ボタンを実装。

### 🇨🇳 简体中文
- **新增用户自定义滤镜与转场工坊（ISF / GLSL / GL Transitions / Luma & 透明通道 Stinger 视频）**
  - **自定义滤镜（GLSL / ISF `.fs` `.glsl`）**：主输出最多同时叠加 3 个，自动解析 ISF `INPUTS` 生成滑块/开关/取色器并原生接入 **MIDI Learn**；同时支持简洁 GLSL 模板、`uBeat` 节拍联动与按需分配的 `uPrevTex` 上一帧时间残影缓冲。
  - **自定义代码转场（GL Transitions `.glsl`）**：兼容 `gl-transitions.com` 标准，完整联动 Crossfader 手动推子、自动转场与 MIDI 控制。
  - **零代码视频转场（Luma Matte / Alpha Stinger）**：支持黑白渐变遮罩视频（羽化柔和度与反转可调）及透明通道 WebM 过场动画（自定义切镜点），导入后自动归档防丢文件。
  - **4 套开箱示例与一键 AI 提示词**：自带 `CRT Retro`、`Manga Halftone`、`Water Ripple`、`Cyber Blinds`；内置精确行号 WebGL 2.0 编译测试、导入/导出、一键复制 AI 提示词以及 **`一键全关`** 演出急救按钮，冷启动维持 ~0.3 秒。

---

## [v1.3.1] - 2026-12-16

### 🇯🇵 日本語
- **新機能：djay Pro OSC 映像同期連携を追加**（PR [#2](https://github.com/kosakahonoka233-gif/GUGUGAGAVJ/pull/2)）
  - 上部ツールバー **`LINK: OFF ⌄`** の右側ドロップダウン内に **`djay Pro (OSC)`** を統合（起動時オフ、`127.0.0.1` UDP 既定ポート `10000` のみ受信、外部依存追加なし）。djay Pro の 1〜4 デッキを A〜D に割り当て、再生・一時停止・シーク・テンポ変更・チャンネル音量・クロスフェーダー（Automix）に映像を自動追従。
  - 曲ごとのローカル動画割り当て・秒単位オフセット・予備ループ・v1.3.0 素材マッチャーからの手動差し替えに対応し、**オンライン検索の初期設定をオフ（OFF）**へ調整。
- **新機能：Shazam ウィンドウに「YouTube / Bilibili 検索 OFF（曲名のみローカル検索へ送信）」切替を追加**
  - `YT・Bili検索: ON` ↔ `曲名のみ(ローカル)` ボタンを追加。OFF 時はオンライン動画検索を行わず、Shazam で認識した曲名だけを「ローカル素材マッチャー」の検索欄へ自動入力。
- **大幅高速化：起動時のカクつきを根本解消（約 7〜13 秒 → 約 0.3 秒）**
  - WebGL2 メインシェーダーのインライン展開を **23 箇所 → 5 箇所** に削減し、`KHR_parallel_shader_compile` で非同期コンパイル化（`createProgram` メインスレッド停止 `7,320 ms → 0 ms`）。
  - `app.requestSingleInstanceLock()` による多重起動 LevelDB ロック競合防止、Cookies 非同期読込、Web MIDI 遅延初期化を導入し、左上バージョンバッジ `v1.3.1` の表示も復元。
- **謝辞**：素晴らしい djay Pro OSC 連携機能と充実したテストをコントリビュートしてくださった **[@yzhouwang](https://github.com/yzhouwang)** さんに心より感謝いたします🙏

### 🇨🇳 简体中文
- **新增 djay Pro OSC 画面同步联动（视频同步播放与交叉淡化）**（PR [#2](https://github.com/kosakahonoka233-gif/GUGUGAGAVJ/pull/2)）
  - 收纳于顶栏 **`LINK: OFF ⌄`** 右侧下拉菜单内（默认关闭，仅监听本机 `127.0.0.1` UDP 默认 `10000` 端口，零新增第三方依赖）。映射 djay Pro 1–4 通道至 Deck `A–D`，同步播放、暂停、跳转、变速与通道/交叉推子（含 Automix），支持本地视频绑定、秒级偏移、备用循环及手动接管；**在线搜索默认设为关闭（OFF）**。
- **Shazam 窗口新增「关闭 YouTube / Bilibili 在线搜片」切换开关**
  - 支持一键切换 `YT/B站搜片: 开` ↔ `仅识曲(传本地)`，关闭后不发任何外网搜片请求，直接把识曲结果自动填入本地素材匹配小窗的搜索框。
- **彻底解决启动 `.exe` 卡顿（7–13 秒 → 0.3 秒）**
  - 重构 WebGL2 主着色器（`sampleDeckWithFx` 内联调用 **23 → 5**）并接入 `KHR_parallel_shader_compile` 异步编译（主线程阻塞 `7,320 ms → 0 ms`）；加入 `app.requestSingleInstanceLock()` 防止多开抢占 LevelDB 锁；Cookies 导入与 MIDI 枚举改为后台异步/延迟执行，并恢复左上角 `v1.3.1` 版本号显示。
- **特别致谢**：衷心感谢社区贡献者 **[@yzhouwang](https://github.com/yzhouwang)** 提交的高质量 djay Pro OSC 联动 PR 与全套自动化测试，也感谢所有参与实测反馈的 VJ 朋友们！🙏

---

## [v1.3.0] - 2026-12-16

### 🇯🇵 日本語
- **新機能：独立「ローカル素材マッチャー（Local Clip Matcher）」ウィンドウを追加**
  - Shazam パネルとは完全に独立した OS フローティングウィンドウ（上部ツールバーの `Clip` ボタンから起動、既定 `OFF`）。メイン画面外やサブモニターへ自由に移動・サイズ変更でき、位置・サイズ記憶、ライト／ダークテーマ連動、3 言語同期に対応。
  - **OFF 時は負荷完全ゼロ**：ウィンドウが閉じている間は曲目監視・IPC・検索エンジン初期化を一切行わず、CPU・メモリ負荷を 0 に維持。
  - **Windows / macOS ネイティブ高速検索（完全オープンソース準拠）**：Windows では閉源バイナリ（`es.exe` 等）を一切同梱せず、MIT ライセンスの Everything SDK IPC（`WM_COPYDATA` / `koffi`）経由で Everything 1.4 / 1.5 Alpha と直接通信。macOS では標準の Spotlight（`mdfind`）を単一クエリ式で実行し、`.mkv` / `.webm` / `.flv` も含めて高速検索。
  - **曲名クリーニング＆厳密動画フィルタ**：`(TV Size)`・`[Official Video]`・`feat.`・記号を自動整形し、曲名→アーティストの 2 段階検索＋`Fuse.js` 類似度順で上位 15 件を表示（500ms デバウンス＆キャッシュ）。`._*`（Mac 4KB メタデータ）・システムフォルダ・TypeScript `.ts` ファイル（MPEG-TS 同期バイト `0x47` 検証）を自動除外し、再生可能な動画のみ抽出。
  - **ワンクリック `[A][B][C][D]` 読込＆クロスウィンドウ D&D** に対応。Windows / macOS（Apple Silicon `arm64`）両環境でビルド＆自動検証済み。

### 🇨🇳 简体中文
- **新增独立「本地视频素材智能匹配小窗（Local Clip Matcher）」**
  - 独立于 Shazam 的系统级悬浮窗（顶栏 `Clip` 按钮，默认 `OFF`），支持自由拖出主界面、跨屏摆放、记忆坐标尺寸，实时同步主界面的浅/暗主题与中/日/英三语；窗口关闭时彻底释放，保持严格 0 资源占用。
  - **跨平台毫秒级检索（100% 开源合规）**：Windows 端通过 MIT 协议 Everything SDK 的 `WM_COPYDATA` 窗口消息 IPC（`koffi` MIT）直连 Everything 1.4 / 1.5 Alpha（严禁打包闭源 `es.exe`），macOS 端零依赖调用原生 Spotlight（`mdfind`）并兼容 `.mkv` / `.webm` / `.flv`。
  - **歌名智能清洗 + 三层严格视频过滤**：自动清除 `(TV Size)`、`[Official Video]`、`feat.` 及多余符号，两级检索 + `Fuse.js` 模糊排序（500ms 防抖 + 缓存，最多 15 条）；自动拦截 macOS 4KB `._*` 残留文件、系统垃圾目录及 TypeScript `.ts` 源码（基于 MPEG-TS `0x47` 魔数校验），仅返回真实可播视频。
  - 支持 `[A][B][C][D]` 一键直载与跨窗拖拽至任意轨道；同步发布 Windows 64-bit 与 macOS Apple Silicon `arm64` 双端版本。

---

## [v1.2.1] - 2026-12-16

### 🇯🇵 日本語
- **初回起動時の利用声明・ライセンス同意モーダルを追加**
  - メインウィンドウ初回起動時に「永久無料・永続非商用宣言（`PolyForm Noncommercial 1.0.0`）」「免責事項・サードパーティ規約および商標表記」「オープンソース謝辞」を表示し、同意チェック後に起動する仕組みを実装（次回以降は自動スキップ）。
  - モーダル内で中／日／英の言語切替が可能。トップバーに `ⓘ` ボタンを追加し、いつでも再確認できるよう改善。
- **ライセンス・オープンソース謝辞・配布パッケージの整備**
  - プロジェクトライセンスを **`PolyForm Noncommercial License 1.0.0`**（永久無料・非商用・ソース公開）へ正式設定し、全25件のオープンソースコンポーネント一覧をまとめた `THIRD_PARTY_NOTICES.md` を追加。
  - Windows / macOS の配布パッケージ内に `LICENSE` と `THIRD_PARTY_NOTICES.md` を自動同梱するようビルド構成を更新。

### 🇨🇳 简体中文
- **新增首次启动声明弹窗与顶栏随时回看入口**
  - 主窗口首次启动自动弹出三语声明弹窗，清晰呈现「永久免费・永不商用声明（`PolyForm Noncommercial 1.0.0`）」「版权与第三方平台免责声明 + 商标非官方声明」与「开源组件致谢」，勾选同意后记住状态不再打扰；弹窗内支持即时切换中／日／英三语，顶栏新增 `ⓘ` 按钮随时可重新查看。
- **完善协议、开源致谢清单与安装包随附文件**
  - 正式采用 **`PolyForm Noncommercial License 1.0.0`**（永久免费、非商用、源码公开），新增涵盖全部 25 个开源组件的 `THIRD_PARTY_NOTICES.md`，并在 Windows / macOS 安装包构建配置中自动随附 `LICENSE` 与 `THIRD_PARTY_NOTICES.md`。

---

## [v1.2.0] - 2026-12-15

### 🇯🇵 日本語

#### 新機能・改善
- **Pro DJ Link の Now Playing 連動を DJ ミキサー出力比率（シェア）基準へ強化**
  - Pro DJ Link 接続中は、再生中かつ On-Air の CDJ のうち **DJ ミキサー上で 50% 超（最大フェーダー比率）を占めるチャンネル** を基準に Now Playing カード（曲名・アーティスト・ジャケット・BPM）を自動切替。On-Air 非対応ミキサー環境でも再生中マスター CDJ へ自動フォールバック。
  - `LINK` パネルに各 CDJ の `MIX xx%` バッジを追加し、仮想 CDJ-3000＋DJM-A9 シミュレーターではフェーダーをドラッグ操作して 50% 超での切替をそのまま確認可能。
- **画面 1/4 サイズ（最小 `920×520`）対応＆2デッキ／4デッキ小画面 UI の全面最適化**
  - **2デッキ表示の左右の大きな黒帯を解消**：2デッキモードを「左 16:9 映像プレビュー＋右コントローラー」の横並びカードへ刷新し、画面の無駄を省いて映像を大きく見やすく改善。
  - ウィンドウ最小サイズを `1120×720` → **`920×520`**（1080p 画面の約 1/4 サイズ）へ調整し、ボタン表記や機能要素を隠さず快適に使えるコンパクト設計に最適化。
- **MIDI Learn で再生速度（倍速セレクタ）を選択・バインド可能に**
  - 各デッキの再生速度（`deck.<A|B|C|D>.playbackRate`：`0.5x〜2.0x`）を MIDI Learn 対応化。CC フェーダー／ノブでの段階切替、Note ボタンでの順次サイクル、相対エンコーダーでの増減に対応。

#### 不具合修正
- **メインウィンドウを最小化（非表示）にすると外部出力映像がカクつく不具合を修正**：`disable-background-timer-throttling`・`disable-backgrounding-occluded-windows`・`disable-background-media-suspend`・`BackgroundVideoTrackOptimization` 無効化および外部出力中の `powerSaveBlocker` を有効化。さらに WebGL コンポジターにバックグラウンド用 **30fps Web Worker ハートビート＋明示フレームプッシュ** を組み込み、メイン画面を最小化しても外部プロジェクター出力が滑らかな 30fps を維持。
- **Bilibili 動画をクリックしても `00:00` のまま黒画面で再生が始まらない不具合を根本修正**：Bilibili 海外向け Akamai CDN（`upos-hz-mirrorakam.akamaized.net`）や UPOS（`bilivideo.com`）が FFmpeg の終端なしリクエスト（`Range: bytes=0-` / Range なし GET）を `HTTP 403 / 567` で弾く仕様に対し、ローカル配信サーバー側で **2MB 刻みの有限レンジ分割プロキシ（HTTP 206）** 経由で FFmpeg へ供給する方式へ刷新。あわせて過剰に短かった FFmpeg の `-probesize` / `-analyzeduration` を是正し、初回クリックから安定・高速再生を実現。
- **4デッキ表示でウィンドウを最小化すると `CUE` ボタンが画面外に切れて見えなくなる不具合を修正**（レスポンシブ Flex 化＋映像下限見直しにより最小 `920×520` でも常に表示・クリック可能）。
- **MIDI Learn モード中に倍速セレクタ（`<select>`）をクリックしても割り当て対象として選択できない不具合を修正**。
- **Numark DJ2GO2 Touch 等のジョグホイール感度が過敏すぎる問題を修正**：1ステップあたりの移動量を `0.4s` → `0.025s`（約16分の1）へ抑え、急加速スパイクのソフト制限・36ms シーク合流処理・MIDI パネル内の「ジョグホイール感度（`0.1x〜3.0x`）」スライダーを追加。
- **macOS（Apple Silicon `arm64`）版も v1.2.0 へ同期更新**。

---

### 🇨🇳 简体中文

#### 新增与优化
- **Pro DJ Link 深度联动 Now Playing（按 DJ 调音台 Mixer 占比自动切换）**
  - Pro DJ Link 在线时，Now Playing 磨砂玻璃小窗严格跟随 DJ 正在播放的内容，按各路 CDJ 在 DJ 调音台中的推子占比（>50% / 最高推子占比优先；无 On-Air 信号的模拟调音台自动回退至主播放 CDJ）实时更新歌名、艺人、封面与 BPM。
  - `LINK` 面板新增各 CDJ 实时 `MIX xx%` 占比标签；模拟器模式下的推子升级为可拖动滑块，方便离线直接测试推子过半切换效果。
- **支持 1/4 屏幕小窗口（最小 `920×520`）与 2/4 通道小窗 UI 专项重构**
  - **消除 2 通道左右多余黑边**：2 通道模式升级为「左 16:9 视频监视器 + 右操作区」横向排布，彻底去掉左右宽黑边，小窗与大屏观感都更紧凑高效。
  - 最小窗口从 `1120×720` 调整至 **`920×520`**（标准 1080p 屏幕约 1/4 面积），确保所有顶栏按钮文字、混合模式、`图片图层`、`黑场` 与各通道按钮完整显示不缺失。
- **MIDI Learn 新增支持各通道倍速钮（`0.5x–2.0x`）**
  - 完整接入 `deck.<A|B|C|D>.playbackRate` 映射（CC 旋钮/推子映射各速度档位、Note 按键/打击垫循环切档、相对编码器步进加减）。

#### 问题修复
- **修复主窗口最小化（隐藏）后外部大屏输出画面卡顿/掉帧的问题**：补全 Chromium 后台解码与遮挡保护参数（`disable-background-timer-throttling`、`disable-backgrounding-occluded-windows`、`disable-background-media-suspend`、禁用 `BackgroundVideoTrackOptimization`）及外接投屏时的 `powerSaveBlocker`；同时在 WebGL2 合成器内新增不受最小化节流的 **30fps Web Worker 后台心跳 + `gl.flush()` + `requestFrame()` 主动推帧**，即使把主控台最小化到任务栏，外接投影仪输出依然丝滑稳定 30fps。
- **彻底根治 Bilibili 视频点击后一直停在 `00:00` 黑屏不播放的顽疾**：定位到 B 站海外 Akamai CDN（`upos-hz-mirrorakam.akamaized.net`）与 UPOS 节点（`bilivideo.com`）会直接对 FFmpeg 的无上限拉流（无 `Range` 或 `Range: bytes=0-`）返回 **`HTTP 403 / 567`** 拒绝访问，且此前过短的 `-probesize 256k / -analyzeduration 200000` 会丢掉 1080p 视频轨；现已在本地媒体服务内新增 **2MB 有限分块 `Range` 代理（100% HTTP 206）** 供 FFmpeg 直播混流与 SSD 缓存统一读取，并恢复标准探测参数与避开不稳定 PCDN，实现 B 站视频首次点击即稳定秒播。
- **修复 4 通道模式下窗口拉到最小时看不到 `CUE` 按钮的问题**（改为弹性自适应布局并优化最小高度，即使 `920×520` 下所有通道 `CUE` 按钮仍 100% 可见可点）。
- **修复 MIDI Learn 模式下倍速下拉钮无法选中的问题**（补全 `<MidiLearnable>` 包裹并拦截原生 `<select>` 菜单弹出）。
- **修复 Numark DJ2GO2 Touch 转盘搓动过于灵敏导致进度条狂飞的问题**：单格步进从 `0.4s` 精细下调至 `0.025s`（柔和 16 倍），加入急转速度峰值限幅、36ms 高频搓盘合流防卡顿，并在 MIDI 面板新增可调「转盘搓动灵敏度（`0.1x–3.0x`）」滑块。
- **macOS（Apple Silicon `arm64`）版同步构建并发布 v1.2.0**。

---

## [v1.1.2] - 2026-12-14

### 🇯🇵 日本語

#### 新機能
- **macOS（Apple Silicon `arm64`）正式対応＆ゼロ警告ワンコマンド導入**
  - GitHub Actions のクラウド環境でビルド・起動検証済みの macOS 版（`GUGUGAGAVJ-1.1.2-arm64.dmg` / `GUGUGAGAVJ-1.1.2-arm64-mac.zip`）をリリース。
  - Chromium 130 H.264/AAC 対応 `libffmpeg.dylib`、Python 不要のスタンドアロン `shazam_recognize`（arm64）、ユニバーサル `yt-dlp_macos`、マイク＆ローカルネットワーク権限宣言、ad-hoc 署名をすべて同梱。
  - Apple 公証なしの無料アプリでブラウザ経由ダウンロード時に出る Gatekeeper 警告を回避するため、**ターミナル1行インストールスクリプト（`scripts/install-mac.sh`）** と **Homebrew Cask（`Casks/gugugagavj.rb`）** を用意。

#### 不具合修正・画質・検索アルゴリズム強化
- **外部出力がプレビューよりぼやける問題を修正（ネイティブ 1080p シャープ画質化）**
  - WebRTC ループバックの `degradationPreference` を `maintain-resolution`（`scaleResolutionDownBy: 1.0`）および `contentHint: 'detail'` へ変更し、1080p→540p/720p への勝手な解像度低下を禁止。
  - ローカル SDP に高ビットレート開始設定（1080p30 時 `min=18Mbps / start=24Mbps / max=35Mbps`）を注入し、1フレーム目からプレビュー同等のくっきりしたアニメ線画・字幕を維持。
- **動画再生開始時に意図しないズーム演出が入る問題を修正**
  - Beat-Sync エフェクトを既定 OFF へ変更（既存設定も自動移行し、Now Playing 配置は維持）。手動 ON 時も再生開始直後の無音→出音スパイクで誤発火しないようベースライン安定化を追加。
- **すりガラス風 Now Playing カードの低透明度（0%〜5%）がプレビューと外部出力でズレる問題を修正**
  - 透明度スライダーを **`0%〜100%`** へ拡張し、ぼかし半径・彩度・枠線・影を透明度と出力スケールに比例して滑らかに減衰。低透明度時に外部出力側だけ白濁・緑濁りする現象を解消。
- **アニソン検索精度の大幅強化**
  - `(Instrumental)` / `(TV Size)` 等の付記を自動除去し、短い英語曲名（例：`First Step`）にもアーティスト／作品名照合を必須化。アルバム名内の作品名（例：`「空色ユーティリティ」キャラクターソング・ミニアルバム`、`TVアニメ「やがて君になる」エンディングテーマ`）を最優先抽出し、Wikipedia 制作会社ページからの他作品誤混入を防止。
  - `KADOKAWAanime`・`FURYU Pictures`・`AniTone`・`MAGES.` 等の連結公式チャンネル名に対応し、公式チャンネルの単曲 `試聴動画` を正しく採用。
  - 曲名を含まない公式アニメ OP/ED（例：`TVアニメ『ゆるキャン△ SEASON３』オープニング映像`）も Stage 2 で確実に救出（全角 `SEASON３` 判定＋Stage 1 未採用 ID の誤スキップ解消）。
  - `PAINTVERSION`（手描きパロディ）・`Dance Practice`・別アーティストによるカバー（例：`CANDY TUNE`）・35秒未満のショート動画・`Audiosurf` 音ゲーを除外し、キャラ特別版（例：`霞特別版 / 雫特別版`）や同一投稿者による独占を制限して原版を上位確保。
  - Bilibili 検索結果の削除済み／地域制限動画（`-404 / -403 / 62002`）を ~150ms 並列チェックで事前に除外。
- **初回クリックでデッキ再生が始まらない不具合の修正＆初回読込高速化**
  - `autoplay-policy=no-user-gesture-required` を追加して Shazam 別窓からの1クリック読込再生を確実にし、`mediaLoader.ts` の重複 `video.load()` による二重 FFmpeg 起動を撤去。
  - 初期接続保護時間を 10 秒へ延長し `ensureVideoPlaying` 自動リトライを導入。さらに 3 分間 URL 解決キャッシュと Bilibili ログイン Cookie 時のネイティブ HTTPS 高速解決（~300ms）を追加。

---

### 🇨🇳 简体中文

#### 新增功能
- **正式支持 macOS（Apple Silicon `arm64`）与零弹窗一键安装**
  - 新增 GitHub Actions 云端自动构建与实机冒烟测试流程，正式发布 `GUGUGAGAVJ-1.1.2-arm64.dmg` 与 `GUGUGAGAVJ-1.1.2-arm64-mac.zip`（内置 H.264/AAC `libffmpeg.dylib`、独立免 Python `shazam_recognize` 与通用 `yt-dlp_macos`）。
  - 提供零成本免浏览器隔离警告的 **终端一行安装脚本（`scripts/install-mac.sh`）** 与 **Homebrew Cask（`Casks/gugugagavj.rb`）**，装完直接双击打开。

#### 修复与画质/算法全面优化
- **修复外接输出比预览糊（锁定原生 1080p 锐利画质）**
  - 外接投屏 WebRTC 切换为 `maintain-resolution` + `scaleResolutionDownBy = 1.0` + `contentHint = 'detail'`，禁止自动降分辨率至 540p/720p；注入本地回环 SDP 高码率起始参数（1080p30 下 `18–35 Mbps` 硬件 H.264），首帧起即与预览窗同样清晰。
- **去除视频开始播放时不必要的缩放特效**
  - 将 Beat-Sync 节拍特效改为默认关闭（自动迁移旧缓存并保留 Now Playing 布局），并增加音频基线预热防止手动开启后在开播瞬间误触发缩放。
- **修复磨砂玻璃 Now Playing 在 5% 透明度下预览与输出不一致**
  - 透明度滑块扩展为 **`0%–100%`**，模糊半径、饱和度、边框与阴影均按透明度与舞台比例同步衰减，低透明度时彻底清透且双屏观感一致。
- **动漫歌搜索算法深度优化**
  - 自动剥离 `(Instrumental)/(TV Size)` 后缀并对短英文歌名（如 `First Step`）强制校验艺人/动画名；优先提取专辑名引号中的动画名（如《空色ユーティリティ》《やがて君になる》），阻止维基制作公司词条跨歌串扰。
  - 支持 `KADOKAWAanime`、`FURYU Pictures` 等连写官方频道，放行官方单曲 `試聴動画`；修复 Stage 2 漏掉标题不含歌名的官方 OP（如《ゆるキャン△ SEASON３》OP），并补全全角季数识别。
  - 过滤 `PAINTVERSION` 恶搞、`Dance Practice`、异艺人翻唱（如 `CANDY TUNE`）、`< 35s` 短视频与 `Audiosurf`；限制角色特别版与单一搬运号刷屏确保原版上榜；新增 B 站死链（`-404`）~150ms 并行预检。
- **修复首次点击导入轨道不播放 & 首次加载提速**
  - 启用 `autoplay-policy=no-user-gesture-required` 解决 Shazam 跨窗导入被拦截；移除 `mediaLoader.ts` 重复 `video.load()` 杜绝双 FFmpeg 竞态；加入 10s 冷启动保护、`ensureVideoPlaying` 自动重试、3 分钟解析缓存与 B 站原生 API ~300ms 极速解析。

---

## [v1.1.1] - 2026-12-14

### 🇯🇵 日本語

#### パフォーマンス改善・GPU ハードウェアデコード対応
- **Windows GPU ハードウェアデコードの完全有効化**
  - 誤って残っていた Linux 向け `VaapiVideoDecoder` 指定を廃止し、`--use-angle=d3d11`・`D3D11VideoDecoder`・`DirectCompositionVideoOverlays`・`--enable-gpu-memory-buffer-video-frames` を有効化（V8 ヒープ上限も 1024MB へ拡張）。Electron 実機にて `video_decode: enabled` および `ANGLE Direct3D11` の稼働を確認済み。
- **通常再生時の数フレーム落ち・微カクつきを根本解消**
  - **WebGL2 ゼロコピー映像転送の解放**：`<video>` テクスチャ転送時に `UNPACK_PREMULTIPLY_ALPHA_WEBGL` を `false` のまま維持し（透過 PNG レイヤー転送時のみ一時 `true`）、ANGLE D3D11 の GPU ゼロコピー経路を有効化。
  - **フレーム同期＆インプレース更新**：`requestVideoFrameCallback` により実際に新フレームがデコードされた時だけ GPU 転送するよう改め、同解像度動画は `gl.texSubImage2D` でインプレース更新（24/30fps アニメ MV の GPU 帯域を半分以下に削減）。
  - **30fps 固定ペーシング＆外部出力 GPU H.264 最適化**：144/165Hz の高リフレッシュレート画面で 77〜80fps まで過剰描画されていた問題を解消し、アニメ・MV ソースに合わせた **位相ロック 30fps 固定**（`1080p30` / `720p30`）へ統一。さらに外部出力（WebRTC ループバック）を 60fps 25Mbps ソフトウェア VP8 から **30fps・12Mbps・GPU ハードウェア H.264 優先（NVENC / QuickSync / AMF）** へ刷新し、すりガラス上の常時パルスアニメーションも撤去してデュアルモニター時のコマ落ちを大幅に低減。
  - **`TrackSenseManager` の購読リーク修正**：`request-sync` および `emit()` 内で `useVJStore.subscribe()` が重複登録されリスナーが指数増殖していた重大不具合を修正。
  - **定常再生中の UI／音声負荷削減**：`MasterConsole`・`MasterMonitor`・`TopToolbar`・`DeckPanel`・`audioEngine` の不要な高頻度再描画と重複パラメータ設定を整理。ローカル配信サーバーに TCP `setNoDelay(true)`・256KB ストリームバッファ・DASH `-thread_queue_size 1024` を適用。
- **アニソン検索の記号正規化・静止画 Topic 除外・公式アニメ PV 補完を強化**：
  - `NFKC` 正規化＋`* / ＊ / + / × / &` 等の記号除去を追加し、`ひめごと*クライシスターズ`（半角）と公式動画の `ひめごと＊クライシスターズ`（全角）の不一致で公式ノンクレジット映像が弾かれる不具合を解消。
  - 静止画ジャケットのみの YouTube 自動生成 `- Topic` チャンネルを公式扱い＆通常一覧から除外し、さらに音ゲー（osu! / ADOFAI）やマイクラ音符ブロック等をフィルタ。アニメ映像候補が少ない場合は公式 TV アニメ PV（PV第1弾/第2弾 等）を自動補完。
- **シークバーの0:00巻き戻り修正＆超高速シーク対応**：
  - 未キャッシュの分割 MP4（`/mux`）で `v.buffered` をシーク可能と誤判定していた問題を解消し、FFmpeg の `-probesize 256k -analyzeduration 200000 -fflags +nobuffer`・AAC `-c:a copy`・マウスを離した瞬間 0ms 反映によりキャッシュ完了前のシーク待ち時間も大幅短縮。
  - 裏 SSD キャッシュを 1.2 秒後から低優先度で開始し、完了後は非出力中デッキを裏で無瞬断にネイティブ HTTP 206 `/mux-cache` へ自動昇格（本番出力中は初回シーク／ループ時に昇格）することで、何度ドラッグしても `< 50ms` で瞬時追従＆0:00 リセット無しを実現。
- **Shazam 聴き取り／映像検索中の再生カクつきを徹底排除**
  - **独立 `UtilityProcess` への完全分離**：Shazam 聴き取りおよび YouTube / Bilibili / Wikipedia 検索を低優先度（`BELOW_NORMAL`）の独立ワーカープロセス（`shazamWorker`）へ切り出し、動画配信サーバーを担うメインプロセスのイベントループ停止・GC 停止・スレッドプール競合を解消（同時実行時のメインプロセス最大遅延 15.8ms）。
  - **常駐 `--daemon` Shazam エンジン**：`shazam_recognize.exe` に JSON-lines 常駐デーモンモードを追加し、Shazam 窓を開いた直後に事前起動（窓を閉じると自動終了）。毎回の PyInstaller 展開・Windows Defender スキャンによる CPU/ディスクスパイクを撤廃し、認識時間を約 1.6〜2秒から約 220ms へ短縮。
  - **YouTube Innertube JSON API ＆ AudioWorklet 移行**：YouTube 検索を軽量な `youtubei/v1/search` JSON API（320×180 サムネイル）へ刷新。Shazam 側のマイク収音を `AudioWorkletNode`（`latencyHint: 'playback'`）＋インライン Web Worker による非同期 WAV 生成へ移行し、UI メーター更新も 150ms 間隔に間引き。
  - **裏 SSD キャッシュの低負荷化**：再生開始 3.5 秒後に `PRIORITY_LOW` で1本ずつ順次キャッシュするよう変更し、`ffmpeg` の `stderr` パイプ詰まり対策と `yt-dlp` タイムアウト（25秒）を追加。

---

### 🇨🇳 简体中文

#### 性能优化与 GPU 硬件解码修复
- **开启 Windows GPU 硬件视频解码快路径**
  - 移除 Windows 端无效的 Linux `VaapiVideoDecoder` 参数，显式启用 `--use-angle=d3d11`、`D3D11VideoDecoder`、`DirectCompositionVideoOverlays`、`--enable-gpu-memory-buffer-video-frames` 与 V8 1024MB 堆上限；在 Electron 实机验证确认 `video_decode: enabled` 与 `ANGLE Direct3D11` 正常生效。
- **根治常规播放期间偶发掉帧 / 几帧卡顿**
  - **解锁 WebGL2 零拷贝 GPU 视频上传**：仅在上传透明 PNG 图片图层时临时切换 `UNPACK_PREMULTIPLY_ALPHA_WEBGL = true`，视频帧全程保持 `false`，打通 ANGLE D3D11 GPU 零拷贝通道（避免逐帧 CPU/着色器回读）。
  - **解码帧精准同步与原地更新**：通过 `requestVideoFrameCallback` 仅在视频真正解码出新帧时才上传纹理，且同尺寸视频改用 `gl.texSubImage2D` 原地覆写（24/30fps 动漫 MV 显存带宽减半）。
  - **锁定 30fps 相位稳帧 + 外接大屏 GPU 硬件 H.264 编码**：修复 144/165Hz 高刷屏渲染跑到 77–80fps 的问题，改为精准相位锁定 **30fps**（`1080p30` / `720p30`），GPU 填充与采集负载直降 60%+；外接大屏 WebRTC 回环从 60fps 25Mbps CPU 软编 VP8 升级为 **30fps / 12Mbps / 优先 GPU 硬件 H.264 编码**（`NVENC` / `QuickSync` / `AMF`），并移除磨砂玻璃上的常驻 CSS 脉冲动画避免高刷重绘，彻底解决双屏投屏掉帧。
  - **修复 `TrackSenseManager` 隐藏监听器泄漏**：修复 `request-sync` 与 `emit()` 内重复调用 `useVJStore.subscribe()` 导致 Zustand 订阅器指数级暴涨的严重性能 Bug。
  - **清理稳态播放冗余开销**：优化 `MasterConsole` / `MasterMonitor` / `TopToolbar` / `DeckPanel` / `audioEngine` 消除无意义高频 React 重渲染与冗余 Web Audio 参数写入；本地媒体服务器启用 TCP `setNoDelay(true)`、256KB 流缓冲及 DASH `-thread_queue_size 1024`。
- **修复特殊符号全半角差异导致搜不到原动画 OP/ED，并彻底清理静止封面 `- Topic` 音频轨**：
  - `stripDecorativeSymbols` 新增 `NFKC` 归一化并剥离 `* / ＊ / + / × / &` 等符号，彻底解决类似 `ひめごと*クライシスターズ`（半角）与官方标题 `ひめごと＊クライシスターズ`（全角）不匹配导致漏掉官方无字幕 ED 的问题。
  - 不再把 YouTube 自动生成的静态专辑封面 `- Topic` 音频频道标为「公式」或占满推荐位（仅当全网无任何视频时兜底 1 条），顺带过滤 `osu!` / `ADOFAI` / 我的世界音符盒 / 动漫音乐推荐等非动画画面视频；并在动画画面较少时自动补充版权方官方 TV 动画 PV（如 PV 第 1 弹 / 第 2 弹）。
- **修复多次拖动进度条弹回 `0:00` 并大幅提速拖动加载**：
  - 禁止对不可随机跳转的分片 MP4 误写 `v.currentTime`；新增松手 **0ms 立即提交**、FFmpeg 极速起播（`-probesize 256k -analyzeduration 200000 -fflags +nobuffer`）与 AAC `-c:a copy` 零重编码，缓存完成前拖动耗时直降 60%+。
  - 后台低优先级 SSD 缓存提前至 1.2s 启动，新增 `/mux-status` + `/mux-cache` 原生 HTTP `206` 字节范围直读，且对未在主输出显示的待机轨道**自动零闪烁后台预升级**（在播轨道则于首次拖动/循环时升级），之后任意高频拖动 `< 50ms` 瞬跳、绝不回 `0:00`。
- **彻底隔离听歌识曲 / 搜索视频时的播放卡顿**
  - **Electron `UtilityProcess` 进程隔离**：新增 `PRIORITY_BELOW_NORMAL` 独立工作进程 `shazamWorker`，接管全部 Shazam 识曲与 YouTube/B站/Wikipedia 检索，确保负责推流的 Electron 主进程事件循环完全不卡顿（实测并发识曲 + 搜索期间主进程最大延迟仅 15.8ms，0 次超过 20ms）。
  - **常驻 `--daemon` 识曲守护进程**：为 `shazam_recognize.py/.exe` 新增 JSON-lines 常驻模式（打开 Shazam 浮窗自动预热、关闭自动退出），彻底消除每次冷启动解压 17MB 单文件与 Windows Defender 扫描引发的 CPU/磁盘毛刺，热识曲耗时由 ~1.6–2s 降至 ~220ms。
  - **Innertube JSON API 与 AudioWorklet 异步录音**：YouTube 搜索切换为精简 `youtubei/v1/search` JSON API（约 3 倍更小载荷 + 320×180 缩略图）；Shazam 窗口切换为 `AudioWorkletNode` + 内联 Web Worker 异步封装 WAV 并节流电平表至 150ms。
  - **低侵入后台 SSD 缓存**：DASH 后台缓存延迟 3.5 秒后以 `PRIORITY_LOW` 串行执行，排空 `ffmpeg` `stderr` 管道防止阻塞并增加 `yt-dlp` 25 秒超时保护。

---

## [v1.1.0] - 2026-12-14

### 🇯🇵 日本語

#### 新機能
- **Pioneer DJ / AlphaTheta Pro DJ Link LAN 連携**
  - `prolink-connect` と純 TypeScript 製インメモリ `MetadataORM` シムを組み込み（C++ ビルド環境不要で Rekordbox `localdb` / `remotedb` に対応）。
  - `169.254.x.x`（Link-Local）優先の有線 LAN アダプター検出、仮想 CDJ 番号の自動割当（既定 ID 5、CDJ-2000NXS2 4台・CDJ-3000 6台の両対応）、パッシブ監視モードを実装。
  - 上部ツールバーに `[LINK: ON/OFF/SIM]` バッジと CDJ 1〜4 監視パネルを追加。曲名・アーティスト・ジャケット・BPM・4拍 Beat Grid LED・On-Air 赤枠・フェーダー位置・`NEXT CUE` 予告を表示し、ワンクリックでアニソン映像検索へ連携可能。
  - `TrackSenseManager` による優先切替：CDJ が On-Air 中は Shazam 自動待機を一時停止し、切断時はメイン再生中デッキ／Shazam と音声ビート検出へ自動切替。
  - **Beat-Sync GPU エフェクト**：Pro DJ Link の Beat Grid を WebGL シェーダーへ直結し、ズーム衝撃・RGBパルス・ビートストロボを DJ のローカット／フィルターに左右されず正確に同期発火。
  - **On-Air 自動切替（オプション）**：On-Air になった CDJ 1〜4 に連動して Deck A〜D を滑らかにクロスフェード。
  - **仮想 CDJ-3000 ＋ DJM-A9 デモ機能**：実機がなくても全連動機能をテスト可能。
- **すりガラス風 Now Playing カード（プレビュー＆外部出力 1:1 同期）**
  - メインプレビューと外部出力を共通の **1920×1080 仮想ステージ座標** で等比スケーリングし、デュアルモニター間でサイズ・位置・ぼかし感がズレないよう統一。
  - 通常再生時は現在メインで出力中のデッキ（ミックス時は 50% 超の側）の曲情報を自動表示し、不要な `SHAZAM` タグを削除。
  - プレビュー上でドラッグ移動・右下ドラッグ／ホイール拡大縮小・ダブルクリック／鉛筆アイコンでの直接テキスト編集（デッキごとに保存）・非表示切替に対応。
  - 「**Now Playing 設定**」ポップアップを新設し、**背景の透明度（5%〜100%、既定 50%）**・スケール・ガラス色調（テーマ連動／ライト／ダーク）をリアルタイム調整可能に。
- **独立「画像レイヤー」フローティングウィンドウ（透過 PNG・複数枚対応）**
  - メイン出力の「ブラックアウト」横に **画像レイヤー** ボタンを新設。動画デッキを使わずに透過 PNG / GIF / WebP / JPG / SVG を何枚でも重ねられます。
  - レイヤーごとの表示切替・前面／背面順・不透明度・拡大縮小・回転・描画モード（通常／スクリーン／加算／乗算／差の絶対値）に対応し、小窓内でもメイン画面上でもそのままドラッグ配置＆拡大縮小可能（外部出力へ 1:1 同期）。
  - WebGL2 側でも透過 PNG のプレマルチプライドアルファ対応と元画像の縦横比維持を実装し、黒フチや横伸びを解消。
- **映像特化の UI 整理**
  - デッキ内の 3バンド EQ パネルを削除し、ボタン表記をシンプルに `FX` へ統一。

#### 不具合修正・パフォーマンス改善
- **ノートPCで Shazam 聴き取り／映像検索中に再生中の動画がカクつく問題を修正**
  - YouTube 検索時に重い 23MB の `yt-dlp.exe` を3本同時に起動していた処理を廃止し、**子プロセスゼロのネイティブ HTTPS (`ytInitialData`) 取得** へ刷新（CPU 負荷 1% 未満・検索速度も約3倍に高速化）。
  - `shazam_recognize.exe`・予備 `yt-dlp.exe`・裏キャッシュ用 `ffmpeg` の実行優先度を `BELOW_NORMAL` へ下げ、WAV 書き出しも非同期化することで本番映像への干渉を解消。
- **4デッキ切替（特に D → A）で反応しないことがある不具合を修正**
  - クロスフェーダー切替・操作時に、現在のペア以外の全画面不透明（通常ブレンド）な動画デッキを自動クリアし、古いデッキが上に被さり続ける問題を解消（透過 PNG レイヤーはそのまま維持）。
  - 左右ボタン押下やフェーダー手動操作時に進行中のオート切替アニメーションを即停止。2デッキ表示時の C・D 非表示方式をオフスクリーン配置へ変更し、復帰時の GPU テクスチャ更新とデコーダ復帰を強化。
- **無線 LAN（WLAN）が有線 LAN として誤判定される不具合を修正**。
- **配布 ZIP 内の日本語・中国語ファイル名文字化けを修正**（UTF-8 ZIP 生成へ切替）。

---

### 🇨🇳 简体中文

#### 新增功能
- **Pioneer DJ / AlphaTheta Pro DJ Link 局域网直连监听**：自动优先 `169.254.x.x` 有线网卡、虚拟 CDJ ID 自动空闲槽（默认 ID 5）及被动只读模式；CDJ 1–4 实时曲目/封面/BPM/Beat Grid/On-Air 红圈与 `NEXT CUE` 预备提示；On-Air 自动暂停 Shazam；Beat-Sync GPU 节拍特效（缩放冲击/色差脉冲/频闪）；可选 On-Air 自动切画面；内置无硬件虚拟 CDJ-3000 + DJM-A9 测试台。
- **磨砂玻璃 Now Playing 卡片（1:1 预览与大屏对齐）**：采用统一 1920×1080 虚拟舞台坐标消除双屏位置/大小偏差；默认跟随主播放轨道（Mix 占比 > 50%），去除 `SHAZAM` 标签；支持原地双击/点铅笔编辑曲名艺人、自由拖动缩放与隐藏；新增「**Now Playing 设定**」弹窗调节磨砂透明度（默认 50%）、缩放与色调。
- **独立「图片图层」多图透明 PNG 悬浮窗**：按钮位于黑场旁，不占用视频通道；支持批量导入透明 PNG/GIF/图片、层级上下排序、逐层显隐、透明度、缩放、旋转、混合模式及浮窗/主画面直接拖动缩放（1:1 同步至外接大屏）。
- **精简聚焦视频 VJ**：移除通道 3 段 EQ，按钮精简为 `FX`。

#### 修复与优化
- **修复笔记本听歌识曲 / 搜索视频时视频卡顿**：YouTube 搜索改为零子进程原生 Node HTTPS `ytInitialData` 解析（< 1% CPU，速度提升 3 倍）；后台识曲/解析/缓存进程降为 `PRIORITY_BELOW_NORMAL` 且 WAV 异步写盘。
- **修复四轨道切换（尤其是 `D → A`）偶发无反应**：自动清理非当前推子对的全屏不透明视频轨（保留透明 PNG 图层）、手动切轨/拖推子立即中断旧动画、2 通道隐藏 C/D 改用离屏定位并强制刷新 GPU 纹理与唤醒解码器。
- 修复 `WLAN` 误识别为有线 LAN，以及 ZIP 压缩包中日文 PDF 文件名乱码问题。

---

## [v1.0.0] - 2026-12-13

### 🇯🇵 日本語

#### 初回リリース機能
- **WebGL 2.0 4デッキ合成エンジン**：2/4デッキ表示切替、6種の描画モード、位置・拡大・回転・クロップ、4種のトランジション（フェード／ワイプ／グリッチ／ズームブラー）、9種のリアルタイム GPU フィルター、7種の画面レイアウト、枠なしフルスクリーン外部出力（出力ソース `PGM / A / B / C / D` 切替）。
- **ローカル＆オンライン動画再生**：MP4/WebM のハードウェア再生、MKV/AVI/MOV/FLV の FFmpeg リアルタイム Remux、`yt-dlp` による YouTube / Bilibili 1080p H.264 再生、クリップボード自動読込、裏 SSD キャッシュ、Cookies 連携（Firefox 同期／インポート／アプリ内ログイン）。
- **アニソン対応 Shazam ウィンドウ**：Python 不要の独立 `shazam_recognize.exe` 同梱、4.5秒早期ヒット終了＋12秒サンプリング、自動 AGC / 手動マイク感度、Wikipedia 曖昧さ回避による作品名・放送期補完、YT 5件＋Bilibili 5件の内容優先ランキング（NCOP/NCED ＞ OP/ED・MV ＞ 2.5次元ライブ ＞ PV ＞ MAD）、AI/歌ってみた/演奏してみた/手描き/音ゲー除外。
- **Web MIDI 連携**：複数台ホットプラグ、4機種内蔵プリセット（`KORG nanoKONTROL2` / `AKAI MIDImix` / `Numark DJ2GO2 Touch` / `AKAI LPD8`）、ワンクリック MIDI Learn、JSON 書出/読込、LED 双方向同期、仮想 MIDI テスト機能。
- **マルチオーディオ CUE 試聴＆3言語 UI**：ヘッドホン CUE 分離出力、ライト／ダークのニューモーフィズム UI、ペンギンアイコン、日本語／中国語／英語 UI と日・中 PDF 説明書。

#### v1.0 開発中に行った主な修正
- 同梱 `ffmpeg.dll` を H.264 / AAC 対応ビルドへ差し替え、Bilibili で音だけ出て映像が出ない問題および YouTube シーク時の黒画面・0:00 巻き戻り問題を解消。
- 長時間再生中のストリーム切れ対策として裏 SSD キャッシュと無停止自動リトライを導入。
- 記号入り曲名（`☆ ♪ !` 等）で検索ヒットしない問題や、キャラソン・C/W 曲の検出率、2.5次元ライブ映像の優先度を改善。
- 狭いウィンドウ幅でのツールバー折り返し崩れと、不自然な日本語訳を全面修正。

---

### 🇨🇳 简体中文

#### 初始正式版核心功能
- WebGL 2.0 四通道实时合成引擎（2/4 通道切换、6 种混合模式、几何裁剪、4 种转场、9 项 GPU 滤镜、7 种多屏布局、一键全屏外接大屏与输出源独立选择）。
- 本地全格式播放（原生硬解 + FFmpeg 实时 Remux）与 YouTube/Bilibili 1080p H.264 直链解析、后台 SSD 缓存、剪贴板自动读取及 Cookies 认证。
- 免 Python 独立 `shazam_recognize.exe` 动漫歌识曲悬浮窗（12s 采样 + 4.5s 早停、AGC/手动增益、日语维基消歧义、YT+B站双源排序、2.5次元真人 Live 支持与 AI/翻唱过滤）。
- Web MIDI 多设备热插拔、4 套出厂预设、一键 MIDI Learn 与双向 LED 灯效同步；Web Audio 多声卡 CUE 耳机预监听；Neumorphism 明暗主题、企鹅图标与中/日/英三语及 PDF 说明书。

#### v1.0 关键修复
- 替换完整 H.264/AAC `ffmpeg.dll` 解决 Bilibili 无画面及 YouTube 拖动进度条黑屏/回跳 0:00 问题；引入后台 SSD 缓存与断流静默自动重连；修复特殊符号曲名搜不到与冷门/角色歌命中率低问题；优化窄屏工具栏布局与日语翻译自然度。
