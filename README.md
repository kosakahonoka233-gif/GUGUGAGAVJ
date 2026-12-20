<div align="center">
  <img src="public/app-icon.png" width="96" height="96" alt="ググガガVJ / GUGUGAGAVJ" />
  <h1>ググガガVJ / GUGUGAGAVJ</h1>
  <p><strong>アニクラ・クラブ現場向けの軽量 GPU リアルタイム VJ ソフト ｜ 轻量级高性能实时 VJ 混音演出台</strong></p>
  <p>
    <a href="https://github.com/kosakahonoka233-gif/GUGUGAGAVJ/releases/latest">
      <img src="https://img.shields.io/github/v/release/kosakahonoka233-gif/GUGUGAGAVJ?style=flat-square&color=0284c7&label=Release" alt="Latest Release" />
    </a>
    <a href="https://github.com/kosakahonoka233-gif/GUGUGAGAVJ/releases">
      <img src="https://img.shields.io/github/downloads/kosakahonoka233-gif/GUGUGAGAVJ/total?style=flat-square&color=10b981&label=Total%20Downloads" alt="Total Downloads" />
    </a>
    <a href="https://github.com/kosakahonoka233-gif/GUGUGAGAVJ/releases/latest">
      <img src="https://img.shields.io/github/downloads/kosakahonoka233-gif/GUGUGAGAVJ/latest/total?style=flat-square&color=ec4899&label=Latest%20Downloads" alt="Latest Downloads" />
    </a>
    <a href="https://github.com/kosakahonoka233-gif/GUGUGAGAVJ/stargazers">
      <img src="https://img.shields.io/github/stars/kosakahonoka233-gif/GUGUGAGAVJ?style=flat-square&color=f59e0b&label=Stars" alt="GitHub Stars" />
    </a>
    <a href="./LICENSE">
      <img src="https://img.shields.io/badge/License-PolyForm%20Noncommercial%201.0.0-7c3aed?style=flat-square" alt="PolyForm Noncommercial 1.0.0" />
    </a>
  </p>
  <p>
    <a href="#日本語"><strong>日本語</strong></a> ·
    <a href="#中文说明"><strong>简体中文</strong></a> ·
    <a href="#カスタムfx導入--自定义导入指南"><strong>カスタム FX 導入 / 自定义导入教程</strong></a> ·
    <a href="#更新履歴--版本更新日志"><strong>更新履歴 / Changelog</strong></a> ·
    <a href="./CONTRIBUTING.md"><strong>コントリビューション / 参与贡献</strong></a> ·
    <a href="https://github.com/kosakahonoka233-gif/GUGUGAGAVJ/releases/latest"><strong>Win / macOS ダウンロード・下载 (v1.3.2)</strong></a>
  </p>
  <p>
    <code>Electron 33</code> · <code>React 18</code> · <code>TypeScript</code> · <code>WebGL 2.0 (GLSL ES 3.00)</code> · <code>Web Audio API</code> · <code>Web MIDI</code> · <code>Pro DJ Link</code> · <code>ShazamIO</code>
  </p>
</div>

> [!IMPORTANT]
> **永久無料公開・永続非商用宣言 ｜ 永久免费开源・永不商用声明 ｜ Free Forever & Non-Commercial Pledge**
>
> - 🇯🇵 **「ググガガVJ / GUGUGAGAVJ」は永久無料・ソース公開プロジェクトであり、今後も一切商用化・有料化しません。** 体験期限・機能制限・透かし・アカウント登録・課金要素は一切ありません。アニクラやクラブ現場の VJ の皆さまに、ずっと無料で安心して使っていただけます。また、本プロジェクトのコードやビルド済みアプリを第三者が販売・有料配布・商用製品へ組み込むことも禁止しています（[PolyForm Noncommercial 1.0.0](./LICENSE)）。
> - 🇨🇳 **「GUGUGAGAVJ / ググガガVJ」承诺永久免费开源、永不商用、永不收费。** 绝无试用期限、功能锁、水印、账号登录或任何付费墙，欢迎所有 VJ 爱好者免费使用、学习、修改与非商用分享；同时严禁任何个人或机构将本项目代码或安装包用于商业售卖、付费分发或集成至商用产品（详见 [LICENSE](./LICENSE)）。
> - 🇬🇧 **GUGUGAGAVJ is permanently free, source-open, and will never be commercialized.** No trials, no paywalls, no watermarks, no subscriptions — ever. Free for personal study, non-commercial forks, and live VJ/DJ performances; commercial resale or integration into paid products is strictly prohibited under [PolyForm Noncommercial 1.0.0](./LICENSE).

### 画面プレビュー / 界面与功能预览

<p align="center">
  <img src="docs/screenshots/hero-light-ui.jpg" alt="ググガガVJ ライトテーマ UI 全体" width="100%" />
</p>

| アニソン特化 Shazam（聴き取り → 公式映像即読込） | Pioneer Pro DJ Link × すりガラス Now Playing |
| :---: | :---: |
| <img src="docs/screenshots/anisong-shazam.jpg" alt="Anisong Shazam" /> | <img src="docs/screenshots/pro-dj-link-now-playing.jpg" alt="Pro DJ Link & Now Playing" /> |
| **4デッキ同時合成（7レイアウト）＆ 内蔵 WebGL エフェクト** | **Web MIDI 4機種プリセット ＆ MIDI Learn（倍速対応）** |
| <img src="docs/screenshots/webgl-gpu-fx.jpg" alt="4-Deck & Built-in WebGL GPU FX" /> | <img src="docs/screenshots/web-midi-learn.jpg" alt="Web MIDI & MIDI Learn" /> |

<sub>※ プレビュー内の映像は公式 YouTube チャンネル公開映像を使用しています（アニプレックス チャンネル ／ SHOCHIKU animeチャンネル【公式】／ 乃紫(noa)）。</sub>

---

<a id="日本語"></a>
## 🇯🇵 日本語

### 主な機能

#### 1. 4デッキ WebGL 2.0 リアルタイム合成エンジン
- **2デッキ／4デッキをシームレスに切替**：`Deck A / B / C / D` の4系統に対応。2デッキ表示に戻しても裏で C・D の再生は途切れません。
- **全デッキ対応クロスフェーダー**：左右それぞれに A〜D の好きなデッキを割り当て可能（`A↔B`、`B↔C`、`C↔D`、`D↔A` など）。トランジション選択と「オート切替」ボタンが分かれているため誤操作しません。
- **4種類の GPU トランジション**：フェード、ワイプ、グリッチ、ズームブラー。
- **6種類の描画（ブレンド）モード**：通常、加算、乗算、スクリーン、差の絶対値、除外。
- **変形＆トリミング**：デッキごとに拡大縮小・XY位置・回転・上下左右のクロップ（黒帯や字幕カットに便利）を調整できます。
- **リアルタイム GPU エフェクト（各デッキ FX ＋ マスター FX）**：RGBずれ、万華鏡、エッジ検出、モザイク、階調反転、ストロボ、色相・彩度・コントラスト。
- **7種類の画面レイアウト**：ミックス、左右分割（`A/B`・`A/D`・`B/C`・`C/D` 選択可）、上下分割、4分割、PiP、3分割、4連縦並び。
- **ワンクリック外部モニター出力**：プロジェクターや会場モニターへ枠なしフルスクリーン出力（`Esc` で終了）。出力先ディスプレイや出力ソース（`PGM` または `A〜D` 単体）も選べます。プレビューと本番出力は共通の **1920×1080 基準座標** で描画されるため、位置もサイズもそのまま一致します。

#### 2. ローカル動画＆YouTube・Bilibili URL をそのまま再生
- **主要フォーマットを幅広くサポート**：MP4 / WebM / M4V は Chromium のハードウェアデコードで軽快に再生。MKV / AVI / MOV / FLV / TS も内蔵 FFmpeg でリアルタイムに再コンテナ化されるため、ドロップするだけでそのまま再生できます。
- **YouTube / Bilibili を URL から直接デッキへ**：
  - 空欄のまま「読込」を押すとクリップボードの URL を自動で読み取ります。1080p H.264 + AAC を優先取得し、YouTube / Bilibili 動画の再生に対応。
  - 再生開始後に裏で SSD へ無劣化キャッシュ＆回線瞬断時の自動リカバリを行うため、クラブ現場でのループやシークでも映像が途切れにくくなっています。
  - **Cookies 設定パネル**：Firefox からのワンクリック同期、Chrome / Edge の `cookies.txt` インポート・貼り付け、アプリ内ログインに対応。
  - **バックグラウンド Web キャプチャ**：直リンクで開けない生配信ページなどを取り込みたいときの予備ルートも備えています。

#### 3. アニソン特化 Shazam ウィンドウ（聴き取り＆映像検索）
- **必要なときだけ開く独立フローティング窓**：起動時は開かず、上部の `Shazam` ボタンからいつでも呼び出せます。
- **クラブの大音量でも使いやすい収音設計**：最大12秒サンプリング＋人気曲は4.5秒で即ヒット終了。自動 AGC / 手動ゲイン（0.2x〜12x）、対数 dB レベルメーター、聴き取り中だけ本アプリの音を自動ミュートする機能を搭載。
- **アニソン・2.5次元に強い検索＆ランキング**：
  - 日本語 Wikipedia の曖昧さ回避対策でアニメ作品名・放送期・英題/中題を特定し、YouTube（Innertube JSON API）と Bilibili を横断検索。**聴き取り・検索はすべて低優先度の独立ワーカープロセスと常駐 Shazam デーモンで処理されるため、検索中も本番映像がカクつきません**。
  - AI生成タグ・歌ってみた／演奏してみた・手描き・音ゲー譜面・別シーズンの映像を自動で除外。YouTube 5件＋Bilibili 5件をプラットフォーム問わず内容重視で並べ替えます：**ノンクレジット OP/ED ＞ 本編 OP/ED・挿入歌・公式 MV ＞ 2.5次元ライブ映像（ラブライブ！・バンドリ・ウマ娘・アイマス等） ＞ PV ＞ MAD**。
  - 候補下の `A / B / C / D` ボタンを押すだけで、曲名・アーティスト・ジャケット付きで対象デッキへ読み込めます。

#### 4. ローカル動画素材マッチャー（独立フローティングウィンドウ・OFF 時負荷ゼロ）
- **必要なときだけ使える独立ウィンドウ**：上部ツールバーの `Clip` ボタンから起動（既定は `OFF`）。Shazam ウィンドウと同様にメイン画面の外やサブディスプレイへ自由にドラッグ移動・リサイズでき、ライト／ダークテーマや言語切替もリアルタイムで同期します。**ウィンドウを閉じている間は常駐処理・IPC・メモリ消費すべて完全に 0** です。
- **Windows / macOS ネイティブ高速検索（完全オープンソース準拠）**：
  - **Windows**：MIT ライセンスの Everything SDK IPC プロトコル（`WM_COPYDATA`）経由で、常駐している Everything と直接通信しミリ秒単位で検索（閉源バイナリ `es.exe` は一切同梱しません）。Everything 1.4 / 1.5 Alpha 両対応。*※ exFAT フォーマットの外付け SSD を使う場合は、Everything の「ツール → オプション → 索引 → フォルダ」から対象ドライブを1回追加しておくと即座にヒットします。*
  - **macOS**：OS 標準の Spotlight（`mdfind`）をそのまま利用するため追加ソフト不要。標準では `public.movie` に入りにくい `.mkv` / `.webm` / `.flv` も自動で拾えます。
- **動画ファイルのみ厳密抽出＆ワンクリック／ドラッグ読込**：Shazam や Pro DJ Link で認識した曲名から `(TV Size)` や記号を自動整形し、曲名→アーティストの2段階検索＋`Fuse.js` 類似度順で上位最大 15 件を表示。Mac の `._*.mkv` ゴミファイルや TypeScript の `.ts` コード（MPEG-TS ヘッダ照合で判別）は自動除外され、右側の `[A][B][C][D]` ボタンまたは別窓からの直接ドラッグ＆ドロップでデッキへ即読込できます。

#### 5. Pioneer DJ / AlphaTheta Pro DJ Link LAN 直結
- **LAN ケーブル1本で CDJ / DJM と連携**：`169.254.x.x`（Link-Local）有線 LAN アダプターを優先検出し、仮想 CDJ 番号も空きスロットを自動選択（既定 ID 5、CDJ-2000NXS2 の4台上限・CDJ-3000 の6台上限の両対応／パッシブ監視モードあり）。
- **曲情報・BPM・On-Air をリアルタイム取得**：CDJ 1〜4 の曲名・アーティスト・ジャケット・BPM・4拍 Beat Grid LED・On-Air 赤枠・フェーダー位置を表示。フェーダーが上がる前から `NEXT CUE` で次の曲を確認でき、そのままワンクリックでアニソン映像を検索できます。
- **自動ソース切替**：CDJ が On-Air 中は Pro DJ Link を優先して Shazam 待機を自動停止し、LAN 切断時はメイン再生中のデッキ／Shazam・音声ビート検出へ自動で戻ります。
- **3つのビジュアル連動**：
  1. **すりガラス風 Now Playing カード**：普段はメイン出力中のデッキ（ミックス時は 50% 超の側）を自動表示。**ダブルクリックや鉛筆ボタンで曲名・アーティストを直接編集**でき、**既定 50% の背景透明度**・ライト／ダーク色調・ドラッグ移動・拡大縮小・非表示のすべてが外部出力と 1:1 で連動します。
  2. **Beat-Sync エフェクト**：CDJ の正確な Beat Grid を WebGL シェーダーへ直結し、ズーム衝撃・RGBパルス・ビートストロボを発火。DJ のローカットやフィルター操作の影響を受けません。
  3. **On-Air 自動切替（任意 ON）**：On-Air になった CDJ 1〜4 に合わせて Deck A〜D を自動でクロスフェードします。
- **仮想 CDJ-3000 ＋ DJM-A9 デモ機能**：実機が手元になくても、切替・On-Air・BPM 変更・エフェクト連動をすべてテストできます。

#### 6. 独立した「画像レイヤー」フローティングウィンドウ（透過 PNG 対応）
- **ブラックアウト横のボタンから起動**：動画デッキを潰さずに、独立した小窓で何枚でも画像を重ねられます。
- **複数枚・透過 PNG の本格レイヤー管理**：透過 PNG / GIF / WebP / JPG / SVG をまとめてドロップ追加でき、元画像の縦横比を保ったまま黒フチなしで綺麗に表示。表示／非表示・前面／背面の並び替え・不透明度・拡大縮小・回転・描画モード（通常／スクリーン／加算／乗算／差の絶対値）に対応し、小窓内でもメインプレビュー上でもそのままドラッグ移動＆ホイール拡大縮小できます。

#### 7. Web MIDI コントローラー＆MIDI Learn
- **複数台ホットプラグ＆LED 双方向同期**：USB MIDI 機器をつなぐと自動認識し、CUE・ミュート・エフェクトの ON/OFF に合わせてハードウェア側の LED も自動点灯／消灯します。
- **4機種の内蔵プリセット**：`KORG nanoKONTROL2`、`AKAI MIDImix`、`Numark DJ2GO2 Touch`（ジョグでの細かなシーク対応）、`AKAI LPD8`（押している間だけ効くモメンタリーFXパッド＋8ノブ）。
- **ワンクリック MIDI Learn**：画面のツマミやボタンを選んで物理コントローラーを動かすだけで即割り当て。JSON の書き出し／読み込みや、機材なしで確認できる仮想 MIDI テスターも内蔵しています。

#### 8. マルチオーディオ CUE 試聴・テーマ切替・省負荷設計
- **ヘッドホン CUE 出力**：Web Audio API の `setSinkId()` により、メイン出力（PA）とモニター出力（CUE）を別々のオーディオ機器へ分離できます。
- **ニューモーフィズム UI（ライト／ダーク自動切替）**：OS テーマに自動追従し、日本語・簡体字中国語・英語をいつでも切替可能。日本語／中国語の PDF 説明書も同梱しています。
- **ノートPC向けの軽量＆GPU ハードウェアデコード設計**：Windows の `ANGLE D3D11` / `D3D11VideoDecoder` による GPU ハードウェアデコードとゼロコピー WebGL2 テクスチャ転送、高リフレッシュレート画面でも無駄な描画を行わない **30fps 固定ペーシング**（`1080p30` / `720p30`）、外部出力への GPU H.264 ハードウェアエンコード優先送信、裏処理の別プロセス分離により、16GB メモリのノートPCでも安定・滑らかに動作します。

#### 9. djay Pro と OSC で連携（試験機能）
- **[djay Pro OSC 連携](docs/djay-osc.md)**（`LINK: OFF ⌄` メニュー内）で、同じ PC 上の djay Pro に映像を同期できます（`127.0.0.1` UDP のみ・起動時オフ）。ローカル動画を曲ごとに割り当て、再生・シーク・テンポ変更・Automix に追従します。オンライン検索は初期設定でオフのため、必要な方だけ手動でオンにできます。

#### 10. カスタムフィルター＆トランジション工房（ISF / GLSL / GL Transitions / Luma・透過動画）
- **自分だけのエフェクトや切替演出を自由に追加**：マスターコンソールの **`+ カスタム`**（トランジション欄）または **`カスタム FX`**（マスター FX 欄）から専用工房を開き、以下の3方式すべてに対応します（初回起動時から `CRT Retro`・`Manga Halftone`・`Water Ripple`・`Cyber Blinds` の4種サンプルを同梱）。
  1. **カスタムフィルター（ISF `.fs` / GLSL `.glsl`）**：最大3つまで同時重ね掛け可能。ISF 規格の `INPUTS` からスライダー・ON/OFF・カラーピッカーを自動生成し、**そのまま MIDI Learn で物理ツマミへ割り当て可能**。
  2. **シェーダートランジション（GL Transitions `.glsl`）**：[gl-transitions.com](https://gl-transitions.com/) 準拠のコードを貼るだけでクロスフェーダー＆オート切替に連動。
  3. **コード不要の動画トランジション（Luma Matte / Alpha Stinger）**：After Effects 等で書き出した白黒ルママット動画（`.mp4`/`.mov`）や透過 WebM（VP8/VP9 Alpha）スティンガーをそのまま読み込んで切替可能。
- **現場で安心の保護設計**：起動時の事前コンパイルなし（起動速度 0.3 秒維持）、GPU サンドボックスによる無限ループ検知、エラー時は該当 FX のみ自動スキップして本番出力を暗転させない保護機能、さらにワンクリック **`すべて OFF`** 緊急回避ボタンを装備。

### ダウンロード＆インストール

#### Windows 64-bit（インストール不要版）
Python や FFmpeg の別途インストールは不要です。[Releases ページ](https://github.com/kosakahonoka233-gif/GUGUGAGAVJ/releases/latest) から `GUGUGAGAVJ_v1.3.2_Win64.zip` をダウンロードし、フォルダごと展開して `GUGUGAGAVJ.exe` を起動してください。

#### macOS（Apple Silicon M1 / M2 / M3 / M4 対応）

> **なぜ「ターミナル1行コマンド」または「Homebrew」でのインストールを推奨しているのか？**
> 本ソフトは無料の個人開発・ソース公開アプリであり、年額 $99 の Apple Developer Program 公証（Notarization）を取得していません。macOS の仕様上、Safari や Chrome などのブラウザから `.dmg` を直接ダウンロードすると自動的に隔離属性（`com.apple.quarantine`）が付与され、初回起動時に「開発元を確認できないため開けません／壊れています」と表示されます。
> **ターミナル（`curl`）や Homebrew 経由でインストールすると隔離属性が付かないため、インストール後は「アプリケーション」フォルダからダブルクリックするだけでそのまま起動できます。**

**方法 1：1行コマンドで自動インストール（いちばん簡単・おすすめ）**
Mac の「ターミナル」を開き、下のコマンドをコピー＆ペーストして Enter を押すだけで、最新版（H.264 対応 `libffmpeg`・独立 Shazam エンジン・`yt-dlp` 同梱）が `/Applications/GUGUGAGAVJ.app` に自動導入され起動します。

```bash
curl -fsSL https://raw.githubusercontent.com/kosakahonoka233-gif/GUGUGAGAVJ/main/scripts/install-mac.sh | bash
```

**方法 2：Homebrew Cask でインストール（Homebrew をお使いの方）**

```bash
brew tap kosakahonoka233-gif/gugugagavj https://github.com/kosakahonoka233-gif/GUGUGAGAVJ
brew install --cask --no-quarantine gugugagavj
```

**方法 3：`.dmg` をブラウザから手動ダウンロードする場合**
1. [Releases ページ](https://github.com/kosakahonoka233-gif/GUGUGAGAVJ/releases/latest) から `GUGUGAGAVJ-1.3.2-arm64.dmg` をダウンロードし、`GUGUGAGAVJ.app` を「アプリケーション」フォルダへドラッグします。
2. 初回起動時に警告が出た場合は、ターミナルで以下の1行を実行してください（次回以降はダブルクリックで起動できます）：
   ```bash
   xattr -cr /Applications/GUGUGAGAVJ.app
   ```
   （または「システム設定 → プライバシーとセキュリティ」下部の「このまま開く」をクリックしてください。）

> 初回に Shazam 聴き取りや Pro DJ Link を使う際、macOS から「マイクへのアクセス」「ローカルネットワークのアクセス」の許可確認が表示されるので「許可」を選んでください。

---

<a id="中文说明"></a>
## 🇨🇳 简体中文

### 核心功能一览
1. **四通道零拷贝 WebGL 2.0 实时合成引擎**：2/4 通道无缝切换（后台播放不中断）、任意四轨道交叉推子（`A↔B / B↔C / C↔D / D↔A`）、4 种转场特效（Fade / Wipe / Glitch / Zoom Blur）、6 种混合模式、几何变换与四边裁剪、9 项通道/主输出 GPU 滤镜、7 种多屏布局预设、一键无边框全屏外接大屏（1920×1080 1:1 像素对齐）。
2. **全格式本地视频 + YouTube / Bilibili 直链硬解**：原生硬解 MP4/WebM + 内置 FFmpeg 实时零转码流式封装 MKV/AVI/MOV/FLV；YouTube/B站 1080p H.264 稳定流、后台 SSD 缓存、剪贴板自动读取、Cookies 认证中心（Firefox 一键同步 / 导入导出 / 内置登录）及离屏网页采集兜底。
3. **动漫歌（Anisong）专属 Shazam 听歌识曲悬浮窗**：独立低优先级 `UtilityProcess` + 常驻 `--daemon` 识曲（热识别 ~220ms，零冷启动卡顿）、4.5 秒热门曲秒出 + 12 秒完整采样、AudioWorklet 录音与 Web Worker 异步编码；日语维基消歧义 + Innertube JSON API / B站双源检索（YouTube 5 + B站 5 按内容混排：NCOP/NCED ＞ 原动画 OP/ED/MV ＞ 2.5次元真人演唱会 Cut ＞ PV ＞ MAD，过滤 AI/翻唱/手书/音游谱面）。
4. **独立「本地视频素材智能匹配小窗」（关闭时零开销，支持跨屏拖出）**：顶栏 `Clip` 按钮一键唤出独立系统悬浮窗（默认关闭，关闭时 0 进程、0 IPC、0 内存占用），可像 Shazam 一样自由拖到主窗口外或副屏。Windows 端基于 **MIT 协议 Everything SDK（`WM_COPYDATA` IPC）** 与后台 Everything 毫秒级直连（严禁打包闭源 `es.exe`），macOS 端零依赖调用原生 Spotlight（`mdfind`）。自动清洗 Shazam / Pro DJ Link 歌名后缀并按 `Fuse.js` 相似度排序（上限 15 条），严格拦截 `._*` 残留文件与 TypeScript `.ts` 代码文件（MPEG-TS 文件头校验），支持 `[A][B][C][D]` 一键载入与跨窗拖拽至轨道。
5. **Pioneer DJ / AlphaTheta Pro DJ Link 局域网直连**：自动优先 `169.254.x.x` 有线网卡，实时读取 CDJ 1–4 曲目/封面/精确 BPM/Beat Grid/On-Air 红圈与 `NEXT CUE`；支持 On-Air 自动暂停 Shazam、Beat-Sync GPU 节拍特效、可选 On-Air 自动切画面与内置虚拟 CDJ-3000 + DJM-A9 测试台。
6. **磨砂玻璃 Now Playing 卡片（1:1 双屏同步）**：默认自动跟随主播放轨道（Mix 模式占比 > 50%），支持原地手动编辑曲名/艺人、默认 50% 磨砂透明度与浅/深色调可调、自由拖动缩放与隐藏。
7. **独立「图片图层」多图透明 PNG 悬浮窗**：按钮位于主监视器「黑场」旁，不占用视频轨道；支持一次导入多张透明 PNG/GIF/图片，自由排序、调透明度/缩放/旋转/混合模式，在浮窗或主画面直接拖动缩放并 1:1 同步至外接大屏。
8. **Web MIDI 硬件控制器 + 多声卡 CUE 耳机监听**：支持多设备热插拔、4 套出厂自动预设（`KORG nanoKONTROL2` / `AKAI MIDImix` / `Numark DJ2GO2 Touch` / `AKAI LPD8`）、一键 MIDI Learn 与双向 LED 灯效同步；Web Audio `setSinkId()` 独立分流舞台主输出与耳机监听。
9. **[djay Pro OSC 联动（实验功能）](docs/djay-osc.md)**：默认关闭、仅监听本机 `127.0.0.1` UDP，可为曲目指定本地视频，自动跟随同一台电脑上的 djay Pro 播放、跳转、变速与 Automix 交叉淡化；在线搜索默认关闭，需要时可在 djay 面板手动开启。
10. **自定义滤镜与转场工坊（ISF / GLSL / GL Transitions / Luma & 透明通道 Stinger 视频）**：主控台右上角点击 **`+ 自定义`** 或 **`自定义 FX`** 打开工坊，支持导入或编写自定义滤镜（最多同时叠加 3 个，ISF 参数自动生成滑块并支持 MIDI Learn）、导入 [gl-transitions.com](https://gl-transitions.com/) 着色器转场、零代码导入 AE/Premiere 导出的黑白 Luma Matte 或透明通道 WebM Stinger 转场视频，内置 4 套开箱示例与「一键复制 AI 提示词」按钮，并带有 GPU 安全护栏与「一键全关」急救开关。

### 下载与安装（Windows & macOS）

#### Windows 64-bit（绿色免安装）
无需安装 Python 或 FFmpeg。前往 [Releases 页面](https://github.com/kosakahonoka233-gif/GUGUGAGAVJ/releases/latest) 下载 `GUGUGAGAVJ_v1.3.2_Win64.zip`，完整解压后双击 `GUGUGAGAVJ.exe` 即可运行。

#### macOS（Apple Silicon M1 / M2 / M3 / M4）

> **为什么推荐 Mac 用户用「一行命令」或「Homebrew」安装？**
> 本软件为永久免费的非商用源码公开项目，未购买 $99/年 的 Apple Developer 苹果官方公证证书。根据 macOS 安全机制，凡是通过浏览器 / 微信直接下载的 `.dmg`，系统会自动打上隔离标签（`com.apple.quarantine`），双击时会弹出“无法验证开发者 / 应用已损坏”。
> **通过终端 `curl` 或 Homebrew 下载安装不会触发浏览器隔离标签，装完后即可在「应用程序」里直接双击打开、零弹窗报错。**

**方式 1：一行命令自动安装（最省事 · 推荐）**
打开 Mac 自带的「终端（Terminal）」，粘贴下面这行命令并回车，会自动下载最新版并安装到 `/Applications/GUGUGAGAVJ.app` 且立即启动（内置 H.264 硬解、独立免 Python 识曲引擎与 `yt-dlp`）：

```bash
curl -fsSL https://raw.githubusercontent.com/kosakahonoka233-gif/GUGUGAGAVJ/main/scripts/install-mac.sh | bash
```

**方式 2：使用 Homebrew Cask 安装**

```bash
brew tap kosakahonoka233-gif/gugugagavj https://github.com/kosakahonoka233-gif/GUGUGAGAVJ
brew install --cask --no-quarantine gugugagavj
```

**方式 3：浏览器手动下载 `.dmg`**
1. 从 [Releases 页面](https://github.com/kosakahonoka233-gif/GUGUGAGAVJ/releases/latest) 下载 `GUGUGAGAVJ-1.3.2-arm64.dmg`，将 `GUGUGAGAVJ.app` 拖入「应用程序」。
2. 首次打开若被系统拦截，在终端执行一次以下命令即可永久放行：
   ```bash
   xattr -cr /Applications/GUGUGAGAVJ.app
   ```
   （或打开「系统设置 → 隐私与安全性」点击底部的「仍要打开」。）

> 首次使用 Shazam 听歌识曲或 Pro DJ Link 时，请在 macOS 系统弹窗中允许「麦克风」与「本地网络」权限。

---

<a id="カスタムfx導入--自定义导入指南"></a>
## ✨ カスタムフィルター・トランジションの導入方法 / 自定义滤镜与转场导入指南

### 🇯🇵 日本語ガイド

右下のマスターコンソールにある **`+ カスタム`**（トランジション欄）または **`カスタム FX`**（マスター FX 欄）をクリックすると、「カスタム FX・トランジション工房」が開きます。

#### 方法 1：カスタムフィルター（ISF `.fs` / GLSL `.glsl`）を読み込む
1. **「カスタムフィルター (ISF / GLSL)」** タブを開き、**「ファイル読込」** から `.fs` / `.glsl` ファイルを選択するか、**「新規作成」** でコードを貼り付けます。
   - [editor.isf.video](https://editor.isf.video/) などで公開されている標準 **ISF（Interactive Shader Format）** フィルターに対応しています。
   - ISF ヘッダーの `INPUTS`（`float` / `bool` / `color`）を自動解析してスライダー・トグル・カラーピッカーを生成します。生成されたパラメーターはそのまま **MIDI Learn** でコントローラーへ割り当て可能です。
   - 簡易 GLSL を使う場合は、組み込みの `uTex`（映像）、`uPrevTex`（前フレーム残像フィードバック）、`uTime`（経過秒）、`uBeat`（Pro DJ Link ビートパルス `0..1`）、`uResolution`、`uAmount` をそのまま参照できます。
2. **「コンパイル確認」** で WebGL 2.0 チェック（エラー時は該当行番号を表示）→ **「保存して適用」** を押すとマスター FX 欄にボタンが追加されます（同時有効は最大 3 つまで）。

#### 方法 2：シェーダートランジション（GL Transitions `.glsl`）を読み込む
1. **「シェーダートランジション」** タブを開き、**「ファイル読込」** またはコード欄へ貼り付けます。
2. [gl-transitions.com](https://gl-transitions.com/) の `vec4 transition(vec2 uv)` 形式（`getFromColor(uv)` / `getToColor(uv)` / `progress` / `ratio`）をそのまま利用できます。`uniform float strength; // = 0.5 [0.0..1.0]` と書けば調整スライダーも自動で現れます。
3. **「保存して適用」** を押すとトランジション欄に表示され、クロスフェーダー手動操作・オート切替・MIDI フェーダーすべてに連動します。

#### 方法 3：コード不要！動画トランジション（Luma Matte / 透過 WebM スティンガー）を読み込む
1. **「動画トランジション (Luma / 透過)」** タブを開き、**「トランジション動画を追加」** からローカル動画（`.webm` / `.mp4` / `.mov`）を選択します。
2. 映像の種類に合わせてモードを選択します：
   - **Luma Matte（白黒マスク）**：白黒グラデーション動画の明暗で A ↔ B をワイプ切替します。「境界のぼかし幅」や「白黒マスク反転」を調整できます。
   - **Alpha Stinger（透過スティンガー）**：After Effects / Premiere 等で透過チャンネル付き **WebM（VP8 / VP9 Alpha）** に書き出したアニメを画面上へ重ねながら切り替えます。「映像の切替タイミング」（既定 50%）を、アニメが画面全体を覆う瞬間に合わせてください。
3. **「保存してトランジションに設定」** を押すと自動的にアプリ専用フォルダへコピー保存されるため、元ファイルを移動しても本番中にリンク切れしません。

#### 💡 コードが書けない方へ：ワンクリック「AI用プロンプトをコピー」
左の入力欄に作りたいエフェクト（例：「サイバーパンク風の残像トレイル」など）を入力して **「AI用プロンプトをコピー」** を押すと、入力内容と GUGUGAGAVJ 用の仕様書（`uPrevTex` 残像対応含む）が自動で組み込まれます。そのまま ChatGPT / Claude / Gemini に貼り付けるだけで、貼るだけで動くコードがすぐ手に入ります。

> **保存場所と安全機能**：保存したファイルはすべてアプリデータ内の `custom-fx/` フォルダ（「保存先を開く」ボタンで即アクセス）に管理されます。本番中に表示がおかしくなった場合は、マスター FX 欄の **`全OFF`**（または工房内の **`すべてOFF`**）ボタンで一瞬で全カスタム FX を解除できます。

---

### 🇨🇳 简体中文教程

点击右下角主控台转场栏的 **`+ 自定义`** 或主输出 FX 栏的 **`自定义 FX`**，即可打开「自定义滤镜与转场工坊」（首次打开已自带 `CRT Retro`、`Manga Halftone`、`Water Ripple`、`Cyber Blinds` 4 套示例，可直接试用或参考）。

#### 方式 1：导入自定义滤镜（ISF `.fs` / GLSL `.glsl`）
1. 切到 **「自定义滤镜 (ISF / GLSL)」** 标签页，点 **「导入文件」** 选择本地 `.fs` / `.glsl` 文件，或点 **「新建模板」** 直接粘贴代码。
   - 原生兼容 [editor.isf.video](https://editor.isf.video/) 等站点的标准 **ISF** 滤镜；头部 `INPUTS`（`float` 滑块 / `bool` 开关 / `color` 取色器）会自动生成到主控台，并支持 **MIDI Learn** 硬件旋钮绑定。
   - 也可以写极简 GLSL（内置 `uTex` 当前画面、`uPrevTex` 上一帧时间残影反馈、`uTime` 时间、`uBeat` 节拍脉冲 `0..1`、`uResolution` 分辨率、`uAmount` 强度）。
2. 点 **「编译测试」** 验证 WebGL 2.0 语法（报错会直接标出具体行号，绝不影响主画面），通过后点 **「保存并启用」** 即可在主控台一键开关（最多同时叠加 3 个自定义滤镜）。

#### 方式 2：导入代码转场（GL Transitions `.glsl`）
1. 切到 **「代码转场 (GL Transitions)」** 标签页，点 **「导入文件」** 或直接从 [gl-transitions.com](https://gl-transitions.com/) 复制任意转场代码粘贴进来。
2. 完整支持 `vec4 transition(vec2 uv)`、`getFromColor(uv)`、`getToColor(uv)`、`progress`、`ratio`；使用 `uniform float strength; // = 0.5 [0.0..1.0]` 声明的参数也会自动生成可调滑块。
3. 点 **「保存并启用」** 后就会出现在主控台转场按钮区，无论是手推 Crossfader、点「自动转场」还是推 MIDI 推子都会实时触发。

#### 方式 3：零代码导入视频转场（Luma Matte 黑白遮罩 / Alpha Stinger 透明通道过场）
1. 切到 **「视频转场 (Luma / Stinger)」** 标签页，点 **「导入本地转场视频」** 选择本地 `.webm` / `.mp4` / `.mov` 文件。
2. 选择对应的混合模式：
   - **Luma Matte**：适合黑白渐变擦除遮罩视频（AE / PR 常见转场素材），可调「边缘羽化柔和度」和「反转黑白遮罩方向」。
   - **Alpha Stinger**：适合带透明通道的 **WebM（VP8 / VP9 Alpha）** 动画过场（如 Logo / 动画角色扫屏切画面），把「底层画面切换点」（默认 50%）拉到动画刚好遮住全屏的位置即可无缝切镜。
3. 点 **「保存并设为当前转场」** 后软件会自动把视频备份到专属目录，后续就算移动或清理下载文件夹也不会在演出现场丢素材。

#### 💡 不会写代码也能玩：一键「复制 AI 提示词」
在左侧输入框写下你想要的效果名称或描述（例如「霓虹残影」「水墨描边」「鱼眼故障」等），再点 **「复制 AI 提示词」**，软件会自动把你写的需求连同 WebGL 2.0 / ISF / `uPrevTex` 时间残影规范拼成提示词复制到剪贴板；直接发给 ChatGPT / Claude / Gemini，把 AI 输出的代码粘回工坊 → 点「编译测试」→「保存并启用」即可立刻生效。

> **本地存储与现场安全**：所有导入的着色器和视频都保存在系统应用目录的 `custom-fx/` 下（点工坊顶部「打开目录」即可直接管理或分享给其他 VJ）。内置 GPU 防卡死护栏，演出现场如需紧急恢复纯净画面，点击主控台 **`全关`**（或工坊顶部 **`一键全关`**）即可一秒卸掉全部自定义滤镜并切回内置转场。

---

<a id="更新履歴--版本更新日志"></a>
## 更新履歴 / 版本更新日志

### [v1.3.2] - 2026-12-20

#### 日本語
- **新機能：ユーザーカスタムフィルター＆トランジション工房（ISF / GLSL / GL Transitions / Luma・透過動画）を追加**
  - **カスタムフィルター（ISF `.fs` / GLSL `.glsl`）**：マスター出力に最大 3 つまで重ね掛け可能。ISF 規格の `INPUTS` からスライダー／ON-OFF／カラーピッカーを自動生成し、そのまま **MIDI Learn** 割り当て＆双方向 LED に対応。
  - **シェーダートランジション（GL Transitions `.glsl`）**：[gl-transitions.com](https://gl-transitions.com/) 準拠の転場シェーダーをインポート・編集し、クロスフェーダー・オート切替・MIDI 操作と完全連動。
  - **コード不要の動画トランジション（Luma Matte / Alpha Stinger）**：白黒ルママット動画（`.mp4` / `.mov`）や透過チャンネル付き WebM（VP8 / VP9 Alpha）スティンガーを読み込み、ぼかし幅・白黒反転・切替タイミングを調整可能。
  - **4種の内蔵サンプル＆AIプロンプト連携**：`CRT Retro`、`Manga Halftone`、`Water Ripple`、`Cyber Blinds` を初期同梱。オンライン編集・行番号付き WebGL 2.0 コンパイル検証・書き出し・**ワンクリック「AI用プロンプトをコピー」**に対応。
  - **起動高速化維持＆現場セーフティ設計**：起動時のカスタムシェーダー事前コンパイルを一切行わず約 0.3 秒の起動速度を維持。無限ループ防止の GPU サンドボックス保護、エラー時の暗転防止バイパス、緊急 **`すべてOFF`** ボタンを実装。

#### 简体中文
- **重磅新功能：新增用户自定义滤镜与转场系统（ISF / GLSL / GL Transitions / 视频转场全套支持）**
  - **自定义滤镜（GLSL / ISF `.fs` `.glsl`）**：挂载于主输出后处理（最多同时叠加 3 个），完整兼容标准 ISF `INPUTS` 自动生成滑块/开关/取色器，全部参数原生支持 **MIDI Learn** 硬件旋钮绑定与双向 LED；同时支持简洁 GLSL 模板并接入 `uBeat` 节拍脉冲。
  - **自定义代码转场（GL Transitions `.glsl`）**：兼容 [gl-transitions.com](https://gl-transitions.com/) 标准，接入 Crossfader 手动推子、自动转场与 MIDI 控制，并自动生成 `uniform` 参数滑块。
  - **零代码视频转场（Luma Matte + Alpha Stinger）**：支持导入黑白渐变遮罩视频（羽化/反转可调）及透明通道 WebM（VP8/VP9 Alpha）过场动画（自定义切镜点），自动归档防丢素材。
  - **自定义 FX 工坊与 4 套开箱示例**：内置 `CRT Retro`、`Manga Halftone`、`Water Ripple`、`Cyber Blinds` 4 套模板；支持文件导入/导出、在线编辑与精确行号 WebGL 2.0 编译测试、**一键「复制 AI 提示词」**（零代码基础也能让 AI 写滤镜/转场）。
  - **零启动拖慢与现场防黑屏**：持久化在 `userData/custom-fx/` 且按需异步编译（冷启动维持 ~0.3 秒）；GPU 安全沙箱拦截无限/超大循环防止显卡驱动超时，出错自动旁路不黑屏，附带 **`一键全关`** 急救按钮。

---

### [v1.3.1] - 2026-12-16

#### 日本語
- **新機能：djay Pro OSC 映像同期連携を追加**（PR [#2](https://github.com/kosakahonoka233-gif/GUGUGAGAVJ/pull/2)）
  - ツールバーをすっきり保つため **`LINK: OFF ⌄`** 分割ボタンのドロップダウン内に **`djay Pro (OSC)`** を統合（起動時オフ、`127.0.0.1` UDP 既定ポート `10000` のみ受信）。djay Pro の 1〜4 デッキを A〜D へ割り当て、再生・一時停止・シーク・テンポ変更・チャンネル音量・クロスフェーダー（Automix）に映像を自動追従させます（動画音声は自動ミュート）。
  - 曲ごとのローカル動画割り当て・秒単位オフセット・予備ループ設定・v1.3.0 ローカル素材マッチャーからの手動差し替えに対応。**オンライン検索は初期設定でオフ（OFF）**とし、ローカル運用時に意図せず外部リクエストが飛ばないようにしました。
- **新機能：Shazam ウィンドウに「YouTube / Bilibili 検索 OFF（曲名のみローカル検索へ送信）」切替を追加**
  - Shazam パネルに `YT・Bili検索: ON` / `曲名のみ(ローカル)` 切替ボタンを追加。オフにすると YouTube / Bilibili へ一切検索をかけず、Shazam で認識した曲名だけを「ローカル素材マッチャー」の検索欄へ自動入力します。
- **大幅高速化：起動時のカクつき・待ち時間を劇的に解消（約 7〜13 秒 → 約 0.3 秒）**
  - WebGL2 メインシェーダーのインライン展開箇所を **23 箇所 → 5 箇所** へリファクタリングし、`KHR_parallel_shader_compile` による非同期バックグラウンドコンパイルを導入（メインスレッドのシェーダーコンパイル停止 `7,320 ms → 0 ms`）。
  - 多重起動による `localStorage` LevelDB ロック競合（約 5.7 秒停止）を防ぐ単一インスタンスロック（`app.requestSingleInstanceLock`）を追加し、Cookies 読込と MIDI 初期化を非同期／遅延実行へ最適化。あわせて左上の `v1.3.1` バージョンバッジ表示も復元しました。
- **謝辞 / Special Thanks**
  - 本バージョンの目玉機能である **djay Pro OSC 映像同期連携**、3 言語 UI、および 39 項目の充実したテストをコントリビュートしてくださった **[@yzhouwang](https://github.com/yzhouwang)** さんに心より感謝いたします！また、日々フィードバックや実機検証を寄せてくださる VJ コミュニティの皆さまにも深く御礼申し上げます🙏

#### 简体中文
- **新功能：新增 djay Pro OSC 画面同步联动（播放同步与交叉淡化）**（PR [#2](https://github.com/kosakahonoka233-gif/GUGUGAGAVJ/pull/2)）
  - 将 **`djay Pro (OSC)`** 优雅收纳进顶栏 **`LINK: OFF ⌄`** 分裂按钮的右侧下拉菜单中（默认关闭，仅监听本机 `127.0.0.1` UDP 默认 `10000` 端口）。自动将 djay Pro 的 1–4 通道映射到 Deck `A–D`，跟随播放、暂停、跳转、变速与推子/Automix 自动混合（视频默认静音）。
  - 支持曲目绑定本地视频与时间偏移、备用循环及无缝兼容 `v1.3.0` 本地素材匹配小窗；**在线搜索默认设为关闭（OFF）**，防止纯本地演出意外外连。
- **新功能：Shazam 窗口新增「关闭 YouTube / Bilibili 在线搜片（仅识曲并直传本地搜索框）」开关**
  - 面板新增 `YT/B站搜片: 开` ↔ `仅识曲(传本地)` 一键切换（自动记忆）。关闭后完全不请求 YouTube / Bilibili，识别出歌名后直接填入「本地素材匹配」小窗搜索框秒出本机视频。
- **启动性能飞跃：彻底根治启动 `.exe` 卡顿（7–13 秒 → 0.3 秒秒开）**
  - 重构 WebGL2 主着色器将 `sampleDeckWithFx` 内联调用从 **23 处精简至 5 处**，并接入 `KHR_parallel_shader_compile` 后台异步编译链接（主线程同步编译卡顿从 **7,320 ms 降至 0 ms**）。
  - 新增 `app.requestSingleInstanceLock()` 单实例锁彻底杜绝多开抢占 `localStorage` LevelDB 导致的 5.7 秒假死；将 Cookies 导入与 MIDI 枚举改为后台异步/延迟执行，并恢复左上角 `v1.3.1` 版本号显示。
- **特别致谢**
  - 衷心感谢社区贡献者 **[@yzhouwang](https://github.com/yzhouwang)** 为本项目贡献了如此高质量的 **djay Pro OSC 画面同步联动** 实现、三语文档与 39 项自动化测试，也感谢所有参与测试与反馈的 VJ 伙伴们！🙏

---

### [v1.3.0] - 2026-12-16

#### 日本語
- **新機能：独立「ローカル素材マッチャー（Local Clip Matcher）」ウィンドウを追加**
  - Shazam ウィンドウとは完全に独立した OS フローティング窓（上部ツールバーの `Clip` ボタンから起動、既定は `OFF`）。メイン画面の外やサブディスプレイへ自由にドラッグ移動・リサイズでき、位置・サイズ記憶、ライト／ダークテーマ連動、日／中／英 3 言語同期に対応。
  - **OFF 時は完全休眠（負荷 0）**：ウィンドウを閉じている間は曲目監視・IPC・サブプロセス・メモリ確保を一切行わず、VJ 本番環境への影響をゼロに抑えています。
  - **Windows / macOS クロスプラットフォーム超高速検索（オープンソース準拠）**：Windows では閉源バイナリ（`es.exe` 等）を使わず、**MIT ライセンスの Everything SDK IPC（`WM_COPYDATA`）** 経由で Everything 1.4 / 1.5 Alpha とミリ秒通信（管理者権限越えの UIPI フィルタ対応）。macOS では OS 標準の **Spotlight（`mdfind`）** をゼロ依存で呼び出し、`.mkv` / `.webm` / `.flv` も含めて検索します。
  - **曲名クリーニング＆動画専用フィルタリング**：Shazam / Pro DJ Link の曲名から `(TV Size)`・`[Official Video]`・`feat.`・装飾記号を自動除去し、曲名→アーティストの 2 段階検索＋`Fuse.js` 類似度ランキング（最大 15 件・500ms デバウンス・キャッシュ付き）を実行。さらに Mac の 4KB `._*` ゴミファイル・システムフォルダ・TypeScript `.ts` コード（MPEG-TS 同期バイト `0x47` で判別）を厳密除外し、**確実に再生できる動画ファイルだけ**を表示します。
  - **ワンクリック `[A][B][C][D]` 読込＆クロスウィンドウ D&D**：候補右側のボタン 1 回、または別窓からデッキへそのままドラッグ＆ドロップしてローカル素材を即再生可能。
  - *ヒント：Windows で exFAT 形式の外付け SSD をお使いの場合、Everything 側の「ツール → オプション → 索引 → フォルダ」から対象ドライブを追加しておくと外付け SSD 内の動画も一瞬でヒットします。*

#### 简体中文
- **重磅新功能：新增独立「本地视频素材智能匹配小窗（Local Clip Matcher）」**
  - 与 Shazam 面板完全解耦的**独立系统悬浮窗**（顶栏 `Clip` 开关，默认关闭），支持像 Shazam 一样自由拖出主界面、跨多屏摆放、记忆坐标尺寸，并实时同步主界面的浅色 / 暗色主题与中／日／英三语。
  - **关闭时严格零开销（Zero-Overhead）**：窗口关闭期间完全销毁渲染进程并释放检索服务，0 监听、0 IPC、0 额外 CPU/内存占用。
  - **跨平台毫秒级检索（100% 开源合规）**：Windows 端绝不打包闭源 `es.exe`，而是通过 **MIT 协议 Everything SDK 的 `WM_COPYDATA` 窗口消息 IPC**（`koffi` MIT）直连本机 Everything 1.4 / 1.5 Alpha（支持跨权限 UIPI 通信与未启动引导）；macOS 端零依赖调用原生 **Spotlight（`mdfind`）**（兼容 `.mkv` / `.webm` / `.flv`）。
  - **智能歌名清洗 + 严格仅限真实视频文件**：自动剔除 Shazam / Pro DJ Link 歌名中的 `(TV Size)`、`[Official Video]`、`feat.` 与多余符号，采用「核心歌名 → 艺人回退」两级检索 + `Fuse.js` 相似度排序（500ms 防抖 + 缓存，最多返回 15 条）；三层严格过滤彻底屏蔽 `._*.mkv`（macOS 4KB 残余文件）、回收站、`node_modules` 及 TypeScript `.ts` 源码文件（基于 MPEG-2 TS `0x47` 文件头魔数校验）。
  - **一键载入 `[A][B][C][D]` + 跨窗拖拽**：每条候选支持点右侧 `[A][B][C][D]` 一键直入对应通道，也支持直接跨窗拖拽至主界面任意轨道。
  - *提示：若 Windows 端使用 exFAT 格式移动 SSD，在 Everything 的「工具 → 选项 → 索引 → 文件夹」中添加一次移动硬盘即可实现毫秒级匹配。*

---

### [v1.2.1] - 2026-12-16

#### 日本語
- **初回起動時の利用声明・ライセンス同意モーダル＆トップバー `ⓘ` ボタンを追加**：初回起動時に永久無料・非商用宣言（`PolyForm Noncommercial 1.0.0`）、免責事項・商標表記、オープンソース謝辞を表示（モーダル内 3 言語切替対応、同意後は自動スキップ）。
- **ライセンス・オープンソース謝辞の正式整備**：`LICENSE`（PolyForm Noncommercial 1.0.0）および全 25 件のオープンソース致謝をまとめた `THIRD_PARTY_NOTICES.md` を追加し、Win / Mac 配布パッケージへ自動同梱。

#### 简体中文
- **新增首次启动三语声明弹窗与顶栏 `ⓘ` 回看按钮**：首次打开展示永久免费非商用宣言（`PolyForm Noncommercial 1.0.0`）、版权与第三方条款免责声明、商标非官方声明及开源致谢（支持弹窗内切换三语，同意一次后不再重复弹出）。
- **正式完善协议与安装包随附文件**：补齐 `LICENSE` 与涵盖全部 25 个开源组件的 `THIRD_PARTY_NOTICES.md`，并在 Windows / macOS 安装包中自动随附。

---

### [v1.2.0] - 2026-12-15

#### 日本語
- **Pro DJ Link 接続時の Now Playing を DJ ミキサー出力比率（シェア）に完全連動**
  - Pro DJ Link 稼働中は、DJ ミキサー上で最も出力比率が高い（50%超／フェーダー優勢な）再生中 CDJ の曲名・アーティスト・ジャケット・BPM を自動で Now Playing カードへ反映（On-Air 非対応ミキサー環境でも再生中マスター CDJ へ自動フォールバック）。
  - `LINK` パネル各デッキにリアルタイムの `MIX xx%` 比率バッジを表示。シミュレーターモードでは各 CDJ のフェーダーを直接スライドして、50%超での Now Playing 自動切替を手元で検証可能。
- **2デッキ／4デッキの小画面レイアウト刷新（画面 1/4 サイズ `920×520` まで縮小対応）**
  - **2デッキ表示の無駄な左右黒帯を解消**：2デッキモードを「左に 16:9 映像プレビュー、右に操作パネル」の横並びカード設計へ刷新し、狭いウィンドウでも映像がくっきり大きく表示されるよう改善。
  - **4デッキ最小化時に `CUE` ボタンが隠れる不具合を修正**：最小ウィンドウサイズを `920×520`（1080p 画面の約 1/4）へ調整し、上部ツールバー・デッキ操作欄・マスターコンソールの全要素を省略せずに表示。4デッキ最小サイズでも `CUE`・再生・ループ・倍速・ブレンド・不透明度・ミュート・音量スライダーがすべて操作可能。
- **MIDI Learn で再生速度（倍速セレクタ）の割り当てに対応＆DJ2GO2 ジョグ感度最適化**
  - 各デッキの再生速度ドロップダウン（`0.5x〜2.0x`）を MIDI Learn 対象に追加。ノブ／フェーダー（CC）での連続切替、パッド／ボタン（Note）での順次サイクル、ロータリーエンコーダー（相対値）での段階増減に対応し、MIDI Learn モード中に OS 標準メニューが開いて選択できない問題も解消。
  - Numark DJ2GO2 Touch 等の高解像度ジョグホイールで少し触れただけでシークバーが大きく飛ぶ問題を修正（`0.4s` → `0.025s`/tick＋急回転ダンピング＋MIDI パネル内に `0.1x〜3.0x` 感度スライダー追加）。
- **メインウィンドウ最小化（非表示）時の外部出力カクつきを解消**
  - メイン画面を最小化・背面化すると OS 側で `requestAnimationFrame` とバックグラウンド動画デコードが間引かれる問題に対し、専用の **30fps Web Worker バックグラウンド駆動＋明示フレームプッシュ** と Chromium 遮蔽・省電力抑制設定を導入。操作画面をしまっても外部プロジェクター出力が滑らかな 30fps のまま維持されます。
- **Bilibili 動画が `00:00` のまま黒画面で再生されない不具合を根本修正**
  - Bilibili 海外 Akamai CDN（`upos-hz-mirrorakam.akamaized.net`）と UPOS サーバーが FFmpeg の終端なしリクエストを `HTTP 403 / 567` で拒否する問題に対し、ローカルサーバー経由の **2MB 有限レンジ分割プロキシ（HTTP 206）** へ切り替え、FFmpeg の過剰な `-probesize` 制限も撤去。初回クリックから確実に 1080p 再生＆SSD キャッシュが動作するよう改善。
- **macOS（Apple Silicon `arm64`）版も同時に v1.2.0 へ更新**

#### 简体中文
- **Pro DJ Link 使用时 Now Playing 全面联动 DJ 端实时曲目与 Mixer 占比**：
  - Pro DJ Link 在线时，Now Playing 磨砂玻璃小窗优先依据 DJ 调音台各路推子占比（>50% 或推子最高者胜出，非联动模拟调音台自动回退至主播放 CDJ）实时切换当前曲目、艺人、封面与 BPM，切歌响应更快且防误触抖动。
  - `LINK` 面板新增各 CDJ 实时 `MIX xx%` 占比徽章；虚拟测试台模式下的推子条升级为可拖动滑块，无真机也能直接拖动验证 >50% 自动切卡。
- **2/4 通道小窗口深度重构，支持缩小至屏幕 1/4（最小 `920×520`）**：
  - **彻底消除 2 通道左右大黑边**：2 通道模式升级为「左侧紧凑 16:9 监视器 + 右侧操控栏」横向卡片布局，去掉两侧多余黑边并放大画面有效面积。
  - **修复 4 通道最小窗看不见 `CUE` 按钮**：最小窗口设为 `920×520`（标准 1080p 屏幕约 1/4），保留顶栏按钮文字、混合模式、`图片图层`、`黑场` 与全部通道核心控件，即使 4 通道拉至最小，`CUE`、播放、循环、倍速、不透明度、静音与音量推子依然 100% 完整可见可点。
- **支持 MIDI Learn 绑定倍速钮（`0.5x–2.0x`）与 DJ2GO2 转盘灵敏度精调**：
  - 为四通道倍速选择器接入 `MidiLearnable` 与完整 MIDI 引擎映射（旋钮/推子 CC 映射档位、打击垫/按键 Note 循环切换、相对编码器步进增减），并修复 MIDI Learn 模式下点击下拉框被系统菜单拦截选不上的问题。
  - 修复 Numark DJ2GO2 Touch 转盘稍微一动进度条狂飞的问题（单格步进由 `0.4s` 精细下调至 `0.025s`，加入急转限幅与高频搓盘合流，并在 MIDI 面板新增 `0.1x–3.0x` 转盘灵敏度滑块）。
- **修复主窗口最小化（隐藏）后大屏输出画面卡顿**：
  - 针对主窗口最小化后 Windows DWM 暂停 `requestAnimationFrame` 与 Chromium 后台视频解码节流的问题，加入不受窗口最小化限制的 **30fps Web Worker 后台心跳 + 主动推帧** 以及 Chromium 遮挡/后台媒体保护与 `powerSaveBlocker`，主窗口隐藏后外接大屏依然保持稳定流畅 30fps。
- **彻底根治 Bilibili 视频点击后黑屏停在 `00:00` 不播放的问题**：
  - 针对 B 站海外 Akamai CDN（`upos-hz-mirrorakam.akamaized.net`）与 UPOS 节点拒绝 FFmpeg 无上限 `Range: bytes=0-`（返回 `HTTP 403 / 567`）以及过短 `-probesize` 导致丢视频轨的问题，新增 **2MB 有限分块 `Range` 本地代理（100% HTTP 206）** 统一供实时混流与 SSD 缓存读取，并优先避开不稳定 PCDN，大幅提升首次点击起播成功率。
- **macOS（Apple Silicon `arm64`）版同步云端构建发布 v1.2.0**

---

### [v1.1.2] - 2026-12-14

#### 日本語
- **macOS（Apple Silicon `arm64`）正式対応＆ワンコマンド／Homebrew 導入**
  - GitHub Actions クラウドビルドにより macOS 版（`.dmg` / `.zip`）を正式提供。Chromium 130 H.264/AAC 対応 `libffmpeg.dylib`、Python 不要のネイティブ `shazam_recognize`、ユニバーサル `yt-dlp_macos`、マイク／ローカルネットワーク権限設定を標準同梱。
  - Gatekeeper の隔離警告を回避してそのまま起動できる **1行インストールスクリプト (`install-mac.sh`)** と **Homebrew Cask (`Casks/gugugagavj.rb`)** を追加。
- **外部出力の画質をプレビュー同等へ大幅向上＆不要な再生開始ズームを撤去**
  - 外部出力 WebRTC で解像度自動低下が起きていた設定を `maintain-resolution`＋`contentHint: 'detail'`＋ローカルループバック高ビットレート（1080p30 時 18–35Mbps、ハードウェア H.264）へ刷新し、本番プロジェクター画面でもプレビューと同じシャープな 1080p 画質を実現。
  - 動画再生開始時に意図せず発火していた Beat-Sync ズーム演出を既定 OFF へ変更（必要な場合のみ `LINK` パネルから手動 ON）。
  - すりガラス風 Now Playing カードの背景透明度を `0%〜100%` へ拡張し、ぼかし量・枠線・影を透明度と出力スケールに比例減衰させ、低透明度でもプレビューと外部出力が完全に一致するよう修正。
- **アニソン検索精度・初回インポート再生の安定性を全面強化**
  - `KADOKAWAanime` / `FURYU Pictures` 等の連結公式チャンネル名と公式 `試聴動画` に対応。`(Instrumental)` 等の付記除去、アルバム名からの作品名抽出、`PAINTVERSION`・別アーティストカバー（例：CANDY TUNE）・35秒未満ショート・音ゲー（Audiosurf 等）の除外、同一投稿者／キャラ特別版の偏り制限、および Bilibili 削除済み（`-404`）リンクの事前除外を追加。
  - 初回クリックでデッキ再生が始まらない不具合（別窓 Shazam からの自動再生制限＋重複 `video.load()`＋早すぎるタイムアウト）を修正し、3分間キャッシュ＆Bilibili 高速ネイティブ API 解決で初回読込を高速化。

#### 简体中文
- **正式支持 macOS（Apple Silicon `arm64`）+ 零隔离一行命令 / Homebrew Cask 安装**：云端构建 `.dmg` 与 `.zip`（内置 H.264/AAC `libffmpeg.dylib`、免 Python 独立识曲引擎与 `yt-dlp_macos`），提供 `install-mac.sh` 一行安装与 `Casks/gugugagavj.rb` 避开浏览器隔离弹窗，装完双击即用。
- **修复外接输出比预览糊、移除开播误触发缩放特效、修复 0%–5% 磨砂透明度不一致**：外接投屏改为 `maintain-resolution` + `detail` + 本地回环 18–35Mbps 硬件 H.264 锁死原生 1080p 锐度；默认关闭 Beat-Sync 避免开播瞬间缩放冲击；Now Playing 透明度扩展至 `0%–100%` 且模糊半径与边框按比例衰减，预览与大屏 1:1 透亮一致。
- **全面强化动漫歌搜索精度与首次导入必播**：修复 `First Step (Instrumental)` 无关结果、`hectopascal` 漏掉 `KADOKAWAanime`、`どこにいても君は君` 特别版霸榜、`レイドバックジャーニー` 漏掉 `FURYU Pictures` 官方 OP 与异艺人翻唱/恶搞版混入，新增 B 站死链（`-404`）~150ms 并行预检；修复首次点导入不播的跨窗自动播放与双 FFmpeg 竞态，并加入 3 分钟解析缓存与 B 站原生 API 极速解析。

---

### [v1.1.1] - 2026-12-14

#### 日本語
- **GPU ハードウェアデコード＆通常再生時のコマ落ち・微カクつきを根本解消**
  - **Windows GPU デコードの完全有効化**：従来の Linux 向けフラグを改め、`ANGLE Direct3D11`・`D3D11VideoDecoder`・`DirectCompositionVideoOverlays`・`GpuMemoryBuffer` を明示有効化。Electron 実機検証にてハードウェア映像デコード（`video_decode: enabled`）と `WebGL2 Direct3D11` の稼働を確認済み。
  - **WebGL2 ゼロコピー映像転送＆30fps 固定ペーシング**：`<video>` 転送時の `UNPACK_PREMULTIPLY_ALPHA_WEBGL` を `false` に保ち（透過 PNG 画像レイヤー描画時のみ一時切替）、ANGLE D3D11 の GPU ゼロコピー経路を解放。さらに高リフレッシュレート画面（120/144/165Hz）で 70〜80fps まで空回りしていた問題を解消し、アニメ・MV ソースに合わせた **位相ロック 30fps 固定**（`1080p30` / `720p30`）へ統一。外部出力 WebRTC も 30fps・12Mbps・**GPU ハードウェア H.264 エンコード優先**へ最適化し、二重画面時のコマ落ちを解消。
  - **Zustand 購読リーク＆UI 再描画スパイクの解消**：`TrackSenseManager` 内で再生ごとにリスナーが指数増殖していた重大バグを修正し、通常再生中の不要な React 再描画・Web Audio 再設定を削減。ローカル配信サーバーの TCP `setNoDelay`・256KB バッファ最適化・DASH キュー拡張も実施。
- **Shazam 聴き取り／映像検索中の映像カクつきを徹底排除**
  - **独立ワーカープロセス化**：Shazam 聴き取りと YouTube / Bilibili / Wikipedia 検索をすべて低優先度の Electron `UtilityProcess` へ完全分離し、動画配信サーバーが動くメインプロセスのイベントループ遅延を排除（同時実行時の最大遅延 15.8ms）。
  - **常駐 Shazam デーモン＆軽量 API**：`shazam_recognize.exe` に常駐 `--daemon` モードを追加（Shazam 窓を開いた直後に事前起動）し、毎回の展開・Defender スキャン負荷を撤廃（約 1.6〜2秒 → 約 220ms）。YouTube 検索も軽量な Innertube JSON API へ切替え、録音は `AudioWorklet`＋Web Worker WAV 生成へ移行、裏 SSD キャッシュも再生開始 3.5 秒後から低優先度で順次実行。

#### 简体中文
- **彻底解决常规播放偶发掉帧/微卡顿，并开启 Windows GPU 硬件解码**：
  - 修复 Windows 启动参数（移除无效 Linux `VaapiVideoDecoder`，启用 `ANGLE D3D11`、`D3D11VideoDecoder`、`DirectCompositionVideoOverlays` 与 GPU 内存缓冲视频帧，实测 `video_decode: enabled`）。
  - 修复 WebGL2 零拷贝上传与锁定 30fps：仅在绘制透明 PNG 图层时临时开启 `UNPACK_PREMULTIPLY_ALPHA_WEBGL`，普通视频保持 `false` 走 GPU 硬件直传；改为相位锁定 **30fps**（`1080p30` / `720p30`，消除高刷屏跑出 77–80fps 空转浪费）；外接大屏 WebRTC 同步锁定 30fps / 12Mbps 并优先选用 **GPU 硬件 H.264 编码**（替代 CPU 软编 VP8），消除双屏投屏掉帧；移除 `Now Playing` 与顶栏高频脉冲动画减少磨砂玻璃重绘。
  - 修复 `TrackSenseManager` 中 `useVJStore.subscribe()` 重复注册导致监听器指数级暴涨的隐藏泄漏，清理常规播放时的 React 高频重绘与多余 Web Audio 调用；优化本地流媒体服务 `setNoDelay`、256KB 读缓冲与 DASH 队列。
- **彻底隔离听歌识曲 / 搜索视频时的播放卡顿**：
  - 新增低优先级 Electron `UtilityProcess`（`shazamWorker`）隔离全部识曲与 YouTube/B站/维基检索，保障主进程视频推流零阻塞（实测并发识曲+搜片时主进程最大延迟仅 15.8ms）。
  - `shazam_recognize.exe` 新增常驻 `--daemon` 模式（打开识曲窗自动预热），消除每次冷启动解压与 Defender 扫描卡顿（从 ~1.8s 降至 ~220ms）；YouTube 搜索升级为精简 Innertube JSON API；前端改用 `AudioWorkletNode` + 内联 Web Worker 异步编码 WAV；后台 DASH SSD 缓存延迟 3.5 秒低优先级串行执行。

---

### [v1.1.0] - 2026-12-14

#### 日本語
- **新機能**
  - **Pioneer DJ / AlphaTheta Pro DJ Link LAN 連携**：有線 LAN（`169.254.x.x` 優先）で CDJ 1〜4 の曲名・アーティスト・ジャケット・BPM・Beat Grid・On-Air・`NEXT CUE` をリアルタイム取得。On-Air 時は Shazam 自動待機を一時停止し、Beat-Sync GPU エフェクト（ズーム衝撃／RGBパルス／ストロボ）と任意の On-Air 自動クロスフェードに対応。実機なしで試せる仮想 CDJ-3000＋DJM-A9 デモ機能を搭載。
  - **すりガラス風 Now Playing カード（プレビュー＆外部出力 1:1 同期）**：1920×1080 共通仮想ステージ座標によりデュアルモニター間のズレを解消。メイン再生中デッキ（ミックス時は 50% 超の側）を自動表示し、`SHAZAM` タグを削除。「Now Playing 設定」から背景透明度（既定 50%）・スケール・色調を調整でき、ドラッグ移動・拡大縮小・ダブルクリック編集・非表示に対応。
  - **独立「画像レイヤー」フローティングウィンドウ（透過 PNG・複数枚対応）**：ブラックアウト横に専用ボタンを追加。複数枚の透過 PNG / GIF / 画像を重ね順・透明度・拡大縮小・回転・描画モード付きで管理でき、プレビュー上でもそのままドラッグ移動＆拡大縮小が可能（外部出力へ 1:1 同期）。
  - **UI 整理**：映像 VJ 用途に合わせ、各デッキの 3バンド EQ を削除して `FX` に一本化。
- **修正・改善**
  - **Shazam 聴き取り／検索中の映像カクつきを修正**：YouTube 検索の並列 `yt-dlp.exe` 起動を廃止し、子プロセス不要のネイティブ HTTPS 取得へ刷新（CPU 負荷 1% 未満・約3倍高速化）。補助プロセスの優先度低下と非同期 WAV 書き出しにより再生映像への影響を排除。
  - **4デッキ切替（特に D → A）で反応しない不具合を修正**：クロスフェーダー切替時にペア外の不透明な動画デッキが上に残り続ける問題を解消（透過 PNG レイヤーは維持）。手動操作時のオート切替キャンセル、2デッキ表示時のオフスクリーン維持、復帰時のテクスチャ再描画・デコーダ復帰を強化。
  - 無線 LAN（WLAN）を有線 LAN と誤判定する問題、および配布 ZIP 内の日中ファイル名文字化け（UTF-8 ZIP 化）を修正。

#### 简体中文
- **新增**：Pioneer DJ Pro DJ Link 局域网直连（含 Beat-Sync Shader、On-Air 自动切画面与虚拟 CDJ-3000 测试台）；1920×1080 1:1 对齐的磨砂玻璃 Now Playing 卡片（跟随 >50% 主播放轨、去 SHAZAM 标签、默认 50% 透明度可调、支持手动编辑/拖动/缩放/隐藏）；黑场旁独立多图片/透明 PNG 图层悬浮窗；精简移除通道 3 段 EQ。
- **修复**：原生 HTTPS 替代并行 `yt-dlp` 搜索彻底解决笔记本识曲/搜片时视频卡顿；修复 `D → A` 等四轨道切换被残留遮挡轨盖住无反应 Bug；修复 WLAN 误识别为有线网卡及 UTF-8 ZIP 说明书文件名乱码。

---

### [v1.0.0] - 2026-12-13

#### 日本語
- **初回リリース**：WebGL 2.0 4デッキ合成エンジン、ローカル動画＆YouTube/Bilibili 1080p H.264 再生（裏 SSD キャッシュ・Cookies 連携）、Python 不要のアニソン特化 Shazam ウィンドウ（2.5次元ライブ映像対応・AI/歌ってみた除外）、Web MIDI 4機種プリセット＆MIDI Learn＆LED 同期、マルチオーディオ CUE 試聴、ライト／ダーク ニューモーフィズム UI、日/中/英 3言語対応と日・中 PDF 説明書。
- **主な修正**：H.264/AAC 対応 `ffmpeg.dll` 同梱による Bilibili 映像欠落・YouTube シーク黒画面の解消、記号入り曲名検索・キャラソン検出率の改善、狭いウィンドウ幅でのレイアウト崩れと不自然な日本語訳を全面修正。

#### 简体中文
- **初始正式版**：WebGL 2.0 四通道合成与 7 种多屏布局、全格式本地与 YouTube/Bilibili H.264 直链硬解 + SSD 缓存、免 Python 动漫歌 Shazam 识曲悬浮窗（含 2.5 次元 Live 推荐与 AI/翻唱过滤）、Web MIDI 4 套预设 + MIDI Learn + 双向 LED、多声卡 CUE 监听、Neumorphism 明暗主题与中/日/英三语及 PDF 说明书。

---

## 開発・ビルド / Development & Build

```bash
npm install --ignore-scripts
npm run dev          # 開発起動 / 开发模式
npm run typecheck    # 型チェック / 类型检查
npm run build:electron # Windows パッケージ作成 / 打包桌面版
```

> フル版パッケージ作成時は `bin/yt-dlp.exe`、`bin/shazam_recognize.exe`、`build/ffmpeg-win-x64/ffmpeg.dll` をローカル配置してください。詳細な変更履歴は [CHANGELOG.md](./CHANGELOG.md) にまとめています。

---

## ライセンス・著作権 / 版权与开源协议 / License

**PolyForm Noncommercial License 1.0.0**（非商用ライセンス / 非商业开源许可）— Copyright © 2026 GUGUGAGAVJ (`kosakahonoka233-gif`)

- 🇯🇵 **非商用であればソースコードの閲覧・改変・フォーク・再配布が可能**です（著作権表示とライセンスの保持が必須）。クラブ・アニクラ等の VJ 現場でのツール利用も無料です。**ソフト本体や改変版の販売・有料配布・商用製品への組み込みは禁止**です。バグ報告や新機能の **Pull Request（PR）も大歓迎**です（マージされたコントリビューションは本プロジェクトと同一の `PolyForm Noncommercial 1.0.0` 永久無料・非商用ライセンスに同意したものとみなします）。詳細は [LICENSE](./LICENSE) をご確認ください。
- 🇨🇳 **非商业用途下可自由阅读、修改、Fork 及分享衍生代码**（须保留原作者版权声明与本协议），并允许在 Club / Anikura 等现场 VJ 演出中免费使用；**严禁任何形式的商业化售卖、付费分发或集成到商业软件中**。非常欢迎提交 Issue 与 **Pull Request（PR）** 共同完善功能（所有合入的贡献均默认遵循本项目 `PolyForm Noncommercial 1.0.0` 永久免费非商用协议）。完整条款见 [LICENSE](./LICENSE)。

---

## 免責事項 / 免责声明 / Disclaimer

> [!NOTE]
> - 🇯🇵 **本ソフトウェアは汎用的なローカル動画ミキシング・ステージビジュアル演出ツールであり、いかなる映像・音声コンテンツもホスティングまたは配布していません。** サードパーティ URL 読込や外部ツール連携機能は、利用者ご自身が権利を保有する素材、または適法な許諾を得た素材の再生のみを目的としています。利用にあたっては、居住国・地域の著作権法および各サードパーティプラットフォームの利用規約を遵守するものとし、本ソフトウェアの利用によって生じた一切の責任は利用者ご本人が負うものとします。また、記載のブランド・商標は各権利者に帰属し、本プロジェクトは独立した非公式プロジェクトです。
> - 🇨🇳 **本软件仅为通用本地视频混音与舞台视觉工具，不托管、不分发任何音视频内容。** 任何第三方链接／外部工具功能仅供用户播放自有或已获合法授权的素材，用户须自行遵守所在国家／地区的著作权法及第三方平台服务条款，由此产生的责任由使用者自行承担。文中提及的第三方商标与品牌均归各自权利人所有，本项目为独立非官方项目，与其无任何隶属或合作关系。
> - 🇬🇧 **This software is solely a general-purpose local video mixing and stage visual tool; it does not host or distribute any audio or video content.** Any third-party URL loading or external tool integration is intended strictly for playing media that you own or have lawful authorization to use. Users are solely responsible for complying with applicable copyright laws and third-party platform Terms of Service in their jurisdiction, and assume full responsibility for any consequences arising from their use. All mentioned trademarks belong to their respective owners; this is an independent, unofficial project.

---

## オープンソース謝辞 / 开源致谢 / Open-Source Acknowledgements

本プロジェクトは以下のオープンソースソフトウェア・コミュニティの成果に支えられています。開発者の皆さまに深く感謝いたします。／ 本项目离不开以下优秀开源项目与社区的支持，谨致以诚挚感谢：

- **デスクトップ・UI / 框架与界面**：[Electron](https://github.com/electron/electron) (MIT) · [React](https://github.com/facebook/react) (MIT) · [TypeScript](https://github.com/microsoft/TypeScript) (Apache-2.0) · [Vite](https://github.com/vitejs/vite) (MIT) · [Tailwind CSS](https://github.com/tailwindlabs/tailwindcss) (MIT) · [Zustand](https://github.com/pmndrs/zustand) (MIT) · [i18next / react-i18next](https://github.com/i18next/i18next) (MIT) · [Lucide Icons](https://github.com/lucide-icons/lucide) (ISC) · [hls.js](https://github.com/video-dev/hls.js) (Apache-2.0)
- **DJ 連携・楽曲認識・ローカル検索 / DJ 联动、识曲与本地检索**：[prolink-connect](https://github.com/EvanPurkhiser/prolink-connect) (MIT) · [ShazamIO](https://github.com/shazamio/ShazamIO) (MIT) · [koffi](https://github.com/Koromix/koffi) (MIT) · [Fuse.js](https://github.com/krisk/Fuse) (Apache-2.0) · [Everything SDK IPC](https://www.voidtools.com/support/everything/sdk/) (MIT)
- **メディア処理・ビルド / 音视频与构建**：[FFmpeg](https://ffmpeg.org/) · [ffmpeg-static](https://github.com/eugeneware/ffmpeg-static) (GPL-3.0-or-later) · [nwjs-ffmpeg-prebuilt](https://github.com/nwjs-ffmpeg-prebuilt/nwjs-ffmpeg-prebuilt) · [yt-dlp](https://github.com/yt-dlp/yt-dlp) (Unlicense) · [electron-builder](https://github.com/electron-userland/electron-builder) (MIT) · [PyInstaller](https://github.com/pyinstaller/pyinstaller)

全コンポーネントのバージョン・ライセンス一覧および商標表記は [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) にまとめています。／ 完整组件版本、开源协议与商标声明请参阅 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
