# *KAWAIKARA*

<p align="center">
  <a href="../../README.MD"><img alt="English" src="https://img.shields.io/badge/Language-English-2563EB?style=for-the-badge"></a>
  <a href="./KR.MD"><img alt="한국어" src="https://img.shields.io/badge/언어-한국어-EA580C?style=for-the-badge"></a>
  <a href="./JP.MD"><img alt="日本語" src="https://img.shields.io/badge/言語-日本語-DC2626?style=for-the-badge"></a>
</p>

<p align="center">
  <img src="../../imgs/kawaikara_banner_title3.png" />
</p>
<p align="center">
<strong>KAWAIKARA</strong> は
<strong>Electron</strong>ベースの
<strong>OTTビューアー</strong>です。
</p>




<!-- Badges  -->
![Windows Support](https://img.shields.io/badge/Windows-Supported-0078D4?style=flat&logo=windows)
![macOS Support](https://img.shields.io/badge/macOS-Supported-0078D4?style=flat&logo=apple)
[![](https://dcbadge.vercel.app/api/server/JJs974BX45?style=flat)](https://discord.gg/JJs974BX45)



<!-- Download Badges -->
[![GitHub release](https://img.shields.io/github/release/fabyday/kawaikara.svg?logo=github)](https://github.com/fabyday/kawaikara/releases/2.1.2)
[![GitHub downloads](https://img.shields.io/github/downloads/fabyday/kawaikara/latest/total.svg?logo=github)](https://github.com/fabyday/kawaikara/releases/latest)
[![GitHub downloads](https://img.shields.io/github/downloads/fabyday/kawaikara/total.svg?logo=github)](https://github.com/fabyday/kawaikara/releases)


<!-- Build Status Badges -->

![build](https://github.com/fabyday/kawaikara/actions/workflows/publish.yaml/badge.svg)
![build](https://github.com/fabyday/kawaikara/actions/workflows/build-dev-branch.yaml/badge.svg)

<!-- Badge End -->

<!-- Intorudction Start -->
私はDiscordで画面を共有し、友人と一緒に動画を見るのが好きです。Discordの配信機能は便利ですが、いくつか制約があります。Discordは一つのアプリケーションウィンドウをキャプチャし、多くのストリーミングサービスはDRMを使用しています。

ブラウザーで直接視聴する方法もありますが、ブラウザーのUIは画面の多くを占めます。求めているのは完全なフルスクリーンではなく、アドレスバー、スクロールバー、タブなどを省いてコンテンツだけを表示する画面です。

そこで、OTTやストリーミングコンテンツにぴったり収まるビューアー、Kawaikaraを作り始めました。

Kawaikaraは単なるOTTビューアーから、ローカル動画再生、Discordでの画面共有、ブラウザー連携、拡張可能なBundle・Pluginシステムを備えた柔軟なメディアプラットフォームへと進化しています。余計なものを省いてコンテンツに集中するという、当初の目標は変わりません。

<p align="center">
  <img src="../../imgs/v3Example0.png" />
  <img src="../../imgs/v3Example1.png" />
</p>

<!-- Intorudction End -->
## 主な機能
- **コンテンツに集中できるOTT視聴**
- **Discordでの画面共有に対応**
- **ローカル動画再生**
- **拡張可能なBundle・Pluginシステム**
- **クロスプラットフォーム対応** (Windows / macOS)
- **ブラウザー連携** — KawaikaraプロトコルとChrome / Firefox拡張機能
## リリースチャンネル

各チャンネルは個別にインストール・更新されます。アプリの識別情報、更新フィード、Chromiumのセッションデータ、Bundle、設定、動画ライブラリーの履歴が分離されているため、Stable、Staging、Nightlyを同時にインストールできます。

| チャンネル | 用途 | ダウンロード |
| --- | --- | --- |
| **Stable** | 最も慎重な更新頻度で提供する、推奨の正式リリースです。 | [Stableをダウンロード](https://github.com/fabyday/kawaikara/releases/latest) |
| **Staging (Beta)** | Stableへの反映前に変更を検証するため、手動で昇格させるベータビルドです。 | [Stagingをダウンロード](https://github.com/Kawaikara/kawaikara-staging/releases/latest) |
| **Nightly** | `dev`から自動生成する開発ビルドです。最新機能を提供しますが、変更に伴うリスクも最も高くなります。 | [Nightlyをダウンロード](https://github.com/Kawaikara/kawaikara-nightly/releases/latest) |

### Macをお使いの方へ


#### [Macインストールガイド](https://github.com/Kawaikara/install-mac)
```
curl -fsSL https://raw.githubusercontent.com/Kawaikara/install-mac/main/install.sh | sh
```




### 詳しくはプロジェクトのホームページをご覧ください

[![](https://img.shields.io/badge/kawaikara-webpage-blue?style=for-the-badge&labelColor=gray)](https://kawaikara.faby.day)
### 関連プロジェクト

#### [KawaiDownloader](https://github.com/fabyday/yt-downloader)

* 単体で動作するKAWAI動画ダウンローダー
* シンプルで直感的な操作
* 拡張性と幅広い用途

#### [Kawaikara Web Extension](https://github.com/Kawaikara/KawaikaraWebExtension) [ Chrome | Firefox ]

* ウェブサイトを**Kawaikara**で直接開く
* 友人と簡単にリンクを共有


## [ドキュメント](../INDEX.MD)

## コントリビューション

開発環境、検証、PR の作成については [Contributing](../../CONTRIBUTING.md)
を参照してください。開発用 PR の対象ブランチは `dev` です。

## MITライセンス

Copyright (c) 2024 fabyday

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
