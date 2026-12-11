<h1 align="center">Tab Volume Manager</h1>

<p align="center">
  <a href="README.md">English</a> | 日本語
</p>

<p align="center">
  <img src="icons/icon128.png" width="96" alt="Tab Volume Manager">
</p>

<p align="center">
  タブごとの音量を最大 400% まで個別に増幅・調整し、<br>
  ページやサイトごとに音量を記憶する Chrome 拡張機能です。
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Chrome-111%2B-4285F4?logo=googlechrome&logoColor=white">
  <img src="https://img.shields.io/badge/Manifest-V3-4285F4">
  <img src="https://img.shields.io/badge/JavaScript-No%20build-F7DF1E?logo=javascript&logoColor=black">
  <br>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-green"></a>
</p>

## 機能
- **個別調整**: タブごとに 0% から 400% まで異なる音量を設定可能
- **ブースト**: 音の小さい動画や音声を 100% 以上に増幅。音割れを抑えるリミッター付き
- **自動保存**: ページごとの音量を記憶し、次に開いたときに復元。ドメイン単位の既定値も設定可能
- **Web Audio 対応**: `<audio>` / `<video>` だけでなく、ゲームなどが Web Audio API で直接鳴らす音声にも適用
- **iframe 対応**: 埋め込み動画にもページの音量を適用
- **多言語対応**: 日本語 / 英語
- **テーマ切り替え**: ライトテーマとダークテーマ

## 動作環境
Google Chrome 111 以降

## インストール方法
この拡張機能は Chrome ウェブストアには公開していないため、以下の手順で手動インストールしてください。

1. [Releases](https://github.com/NECOTAN/tab-volume-manager/releases) から最新バージョンの ZIP をダウンロードします(またはこのページ上部の **Code** -> **Download ZIP**)。
2. ZIP ファイルを解凍します。
3. Chrome で `chrome://extensions/` を開きます。
4. 右上の **デベロッパーモード** をオンにします。
5. 左上の **パッケージ化されていない拡張機能を読み込む** をクリックします。
6. 解凍したフォルダを選択します。

## アップデート方法
1. 新しいバージョンをダウンロードして解凍し、以前のフォルダの中身と置き換えます。
2. `chrome://extensions/` を開き、Tab Volume Manager の再読み込みボタンを押します。
3. 開いているタブを再読み込みします。再読み込みするまで、そのタブでは古いバージョンが動き続けます。

保存済みの音量設定は、そのまま引き継がれます。

## 使い方
拡張機能のアイコンをクリックするとポップアップが開きます。ポップアップには 3 つのタブがあります。

| タブ | 内容 |
| --- | --- |
| 現在のタブ | 表示中のタブの音量を調整します。スライダーを離すと、そのページの音量として保存されます。**リセット** はページ個別の設定を削除し、ドメインの既定値(未設定なら 100%)に戻します。 |
| タブ一覧 | 現在のウィンドウのタブを、音が出ているものから順に表示し、それぞれの音量を調整できます。不要なタブは x ボタンで非表示にできます。 |
| デフォルト設定 | ドメイン(例: `example.com`)の既定の音量を設定します。個別の設定がないページすべてに適用されます。 |

ページ個別の設定とドメインの既定値の両方がある場合は、ページ個別の設定が優先されます。

## 制限事項
- CORS に対応していない別ドメインの音声・動画は、100% 以下に下げることしかできません。ブラウザの仕様上、拡張機能がその音声を加工できないためです。
- DRM で保護されたコンテンツや、一部の独自プレイヤーでは音量が変わらないことがあります。
- Chrome 自体のページ(`chrome://`)や Chrome ウェブストアでは動作しません。

## 開発
ビルド工程のない素の JavaScript です。ファイルを編集したら、`chrome://extensions/` で再読み込みボタンを押し、確認するタブも再読み込みしてください。

### 前提条件
- Google Chrome 111 以降
- Node.js(`scripts/check.mjs` の実行にのみ使用)

### チェック
```bash
node scripts/check.mjs
```
すべてのスクリプトの構文、`manifest.json` と `popup.html` が参照するファイルの有無、`i18n.js` の英語と日本語のキーの一致、ポップアップで外部由来の文字列を HTML として挿入していないことを検査します。

### Git フック(コミットする場合)
コミットする場合は、クローンごとに一度 `.githooks/` のフックを有効にしてください。
```bash
git config core.hooksPath .githooks
```
`pre-commit` は `scripts/check.mjs` を実行し、`commit-msg` は 1 行目の書式を検査します。

## プロジェクト構成

```text
/
├── manifest.json      # Manifest V3。content script はすべてのフレームで document_start に実行
├── inject.js          # ページ側(MAIN world)で動作。Web Audio とメディア再生をフックしてゲインを適用
├── content.js         # 読み込み時に保存済みの音量を適用し、ポップアップからの指示を inject.js に中継
├── background.js      # iframe 内の content script にタブの URL を返す
├── keys.js            # ポップアップと content script で共有する保存キーの処理
├── popup.html         # ポップアップ
├── popup.js
├── popup.css
├── i18n.js            # 英語と日本語のテキスト
├── icons/
├── scripts/
│   └── check.mjs      # 読み込み前のチェック(pre-commit フックから実行)
└── .githooks/         # pre-commit, commit-msg
```

## クレジット
- 拡張機能のアイコン: [Ikonate](https://ikonate.com/) (Licensed under MIT)
- UI のアイコン: [Feather](https://feathericons.com/) (Licensed under MIT)

## 免責事項

**1. ハードウェアおよび身体への影響について**
本拡張機能は、通常の音量上限を超えて音声を増幅(最大 400%)させる機能を有しています。
過度な音量設定は、**スピーカーやヘッドフォンなどのオーディオ機器に不可逆的な物理的損傷**を与える可能性があります。また、長時間または大音量での聴取は、**ユーザーの聴覚に悪影響**を及ぼす恐れがあります。
音量の調整は、必ず低いレベルから徐々に行い、ユーザー自身の責任において慎重に操作してください。

**2. データの取り扱いとプライバシー**
本ソフトウェアは、ユーザーのブラウザ内でのみ動作するように設計されています。
ページやサイトごとの音量設定を保存するためにブラウザのストレージ機能(`chrome.storage`)を使用しますが、**閲覧履歴、入力情報、設定データなどを外部サーバーへ送信・収集することは一切ありません。**

**3. 動作の保証範囲**
本拡張機能は、HTML5 の `<audio>` / `<video>` タグ、および Web Audio API を使用する Web サイトでの動作を想定しています。
CORS に対応していない別ドメインの音声・動画は仕組み上増幅できず、100% 以下への調整のみとなります。また、DRM(著作権保護技術)が用いられているコンテンツなどでは、正常に音量制御が機能しない場合があります。すべてのサイトでの動作を保証するものではありません。

**4. 免責と責任の制限**
本ソフトウェアは「現状有姿(As-Is)」で提供される個人開発の成果物です。
本機能の導入、使用、または使用不能により生じたいかなる損害(ハードウェアの故障、データの損失、業務の停止、精神的苦痛などを含む)についても、開発者は一切の責任を負いません。

**5. 外部環境の変化**
Google Chrome のアップデートや、各 Web サイトの仕様変更により、予告なく機能が利用できなくなる可能性があります。開発者はこれらに対する修正やアップデートの義務を負いません。

## ライセンス
本プロジェクトのソースコードは [MIT License](LICENSE) の下で公開されています。商用・非商用を問わず、ライセンス条項の範囲内で自由にご利用いただけます。
