# コントリビューションガイド / 贡献指南 / Contributing to GUGUGAGAVJ

「ググガガVJ / GUGUGAGAVJ」への関心・ご協力ありがとうございます！
バグ報告、機能リクエスト、MIDI コントローラーのプリセット追加、翻訳の改善、新機能の Pull Request（PR）まで、大小問わず大歓迎です。

感谢你关注并参与「GUGUGAGAVJ / ググガガVJ」！无论是反馈 Bug、提出功能建议、新增 MIDI 控制器预设、润色翻译，还是直接提交新功能 PR，都非常欢迎。

---

## 🇯🇵 日本語

### こんな貢献を歓迎します
- **不具合報告・再現手順の共有**（[Bug Report テンプレート](.github/ISSUE_TEMPLATE/bug_report.yml) からお気軽にどうぞ）
- **新機能・UI 改善・パフォーマンス最適化の PR**
- **新しい MIDI コントローラー用プリセット（`src/presets/midi/*.json`）の追加**
- **日本語・中国語・英語の翻訳やドキュメントのブラッシュアップ**

### ローカル開発の始め方
1. このリポジトリを **Fork** し、手元へ `git clone` します。
2. 依存パッケージをインストールして開発サーバーを起動します：
   ```bash
   npm install --ignore-scripts
   npm run dev
   ```
3. 変更が終わったら、型チェックとビルドが通ることを確認してください：
   ```bash
   npm run typecheck
   npm run build
   ```
4. 分かりやすいタイトルと変更内容（UI 変更がある場合はスクリーンショット付きだと助かります）を添えて **Pull Request** を送ってください。

### ライセンスに関する同意事項
本プロジェクトは **[PolyForm Noncommercial License 1.0.0](./LICENSE)**（永久無料・非商用・ソース公開）のもとで公開されています。本リポジトリへ Pull Request を提出しマージされたコード・アセットは、同一の永久無料・非商用ライセンスのもとで公開されることに同意したものとみなします。

---

## 🇨🇳 简体中文

### 欢迎以下形式的贡献
- **Bug 反馈**：通过 [Bug Report 模板](.github/ISSUE_TEMPLATE/bug_report.yml) 提供系统环境与复现步骤。
- **代码贡献（PR）**：新功能开发、性能优化、Bug 修复。
- **MIDI 控制器预设**：欢迎在 `src/presets/midi/` 下补充更多常见控制器的出厂 JSON 映射。
- **文档与翻译优化**：协助完善中／日／英三语文案或使用指南。

### 本地开发与提交流程
1. 点击右上角 **Fork** 仓库并克隆到本地。
2. 安装依赖并启动开发模式：
   ```bash
   npm install --ignore-scripts
   npm run dev
   ```
3. 提交 PR 前请确保本地通过类型检查与构建：
   ```bash
   npm run typecheck
   npm run build
   ```
4. 发起 **Pull Request**，简述改动内容与测试方式（涉及界面改动建议附带截图）。

### 贡献协议说明
本项目采用 **[PolyForm Noncommercial License 1.0.0](./LICENSE)**（永久免费・永不商用・源码公开）。向本仓库提交并合入的 Pull Request 均视为同意遵循同一永久免费非商用许可协议。

---

## 🇬🇧 English

1. **Fork** this repository and create a feature/fix branch from `main`.
2. Run `npm install --ignore-scripts` and `npm run dev` to start local development.
3. Verify `npm run typecheck` and `npm run build` pass before opening a Pull Request.
4. By submitting a Pull Request, you agree that your contribution will be licensed under this project's **[PolyForm Noncommercial License 1.0.0](./LICENSE)** (permanently free & non-commercial).
