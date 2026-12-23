# Chrome Web Store 掲載原稿 / Listing draft

Name / 名前 **Tab Audio Router** · Category / 推奨カテゴリ **Tools / ツール**（管理画面の現行の分類を優先）

## English

### Summary
Control volume, stereo pan, and output device per Chrome tab.

### Detailed description

Send a music tab to your headphones and keep another tab on the system output. Each tab has its own volume (0–600%), left/right pan and optional limiter to reduce clipping.

1. Play audio in a regular tab and click Tab Audio Router.
2. Choose Enable audio processing, then pick an Output. Add / Select audio device can help reveal more devices.
3. Adjust Volume and Pan. Start with low system volume before boosting. Use Stop processing to restore normal playback.

Designed for desktop Chrome 116+ on Windows 11. Browser pages are restricted. Available outputs depend on Chrome and device permissions. If no browser picker exists, you may explicitly allow temporary microphone access to detect outputs. System Default works without it. Audio stays on your device. No audio is recorded.

A disconnected output may switch to System Default, including speakers. After an interruption, choose Reconnect audio if prompted. Settings stay with the tab during the browser session.

### Single purpose
Control how audio from a user-selected tab plays locally through a chosen output.

### Reviewer instructions
No sign-in. Play a low-volume test tone on a regular HTTPS page. Enable processing, select System Default, test mute at 0%, restore 100%, pan and toggle Limiter. If a second device is available, use Add / Select, deny optional microphone access first and check default playback. Allow detection separately, return to the original tab and select the device. Stop processing. Close the tab.

## 日本語

### 短い説明
Chrome のタブごとに音量、左右バランス、出力デバイスを調整できます。

### 詳細説明
音楽のタブだけをヘッドホンへ、別のタブは既定の出力へ。音量（0〜600%）、左右のパン、音割れを抑えるリミッターをタブごとに設定できます。

1. 通常のタブで音声を再生し、Tab Audio Router を開きます。
2. Enable audio processing を押して Output を選びます。機器が見えない場合は Add / Select audio device を使います。
3. Volume と Pan を調整します。増幅前にOSの音量を十分に下げてください。Stop processing で通常再生に戻ります。

主な対象は Windows 11 のデスクトップ版 Chrome 116 以降です。ブラウザ内部ページには制限があります。出力先は環境や権限によって異なります。ブラウザの出力選択機能がない場合は、機器検出用の一時的なマイクアクセスを選択できます。既定出力には不要です。音声は端末内で処理し録音しません。

機器切断時はスピーカーを含む既定出力に切り替わることがあります。中断時に Reconnect audio が表示されたら押してください。設定はブラウザセッション中、タブごとに保持します。

### 単一目的
利用者が指定したタブの音声を端末内で調整し、選択した出力先で再生すること。

### 審査手順
ログイン不要。通常の HTTPS ページで小音量の試験音を再生。有効化し既定出力で 0% → 100%、パン、Limiter を確認。別機器があれば Add / Select から任意のマイク許可を拒否して既定出力を確認し、別途許可して元タブで機器を選択。停止してタブを閉じる。

## Permission justification / 権限の説明

|Field|English|日本語|
|---|---|---|
|activeTab|Read the invoked tab title and scheme and target that tab for capture.|操作対象のタイトル表示、制限URL判定、対象タブのキャプチャ指定。|
|tabCapture|Get a fresh audio stream ID when the user enables or reconnects processing.|開始・再接続の操作時に音声ストリームIDを新規取得。|
|offscreen|Consume the tab stream with getUserMedia and process it with Web Audio after the popup closes.|Popupを閉じてもタブストリームを取得しWeb Audioで処理。|
|storage|Keep tab settings, recovery intent and detected outputs in session memory. Remove older local preferences on upgrade.|タブ設定・継続希望・検出機器をセッション内に保持。更新時に旧ローカル設定を削除。|
|Remote code|No. All executable code ships in the package.|いいえ。全コードを同梱。|

## Privacy practices / 申告案

Audio from the selected tab, its title and URL scheme, and device names and IDs are handled locally for playback only. Optional microphone tracks allow device detection and are stopped immediately after enumeration. No audio recording, off-device transmission, analytics, sale, unrelated use, credit assessment or third-party sharing.

対象タブ音声・タイトル・URLの種類・機器名とIDを再生目的で端末内処理。任意のマイク取得は機器列挙直後に終了。録音、外部送信、分析、販売、目的外利用、信用評価、第三者提供なし。

- FAQ §3 は端末内だけでも開示を要求。上記と PRIVACY.md を提示。Limited Use の販売・移転禁止、単一目的外利用禁止、信用評価利用禁止の各確認は同意可能。
- If the form asks about local handling, disclose **Website content** (tab audio), **Web history** (current title/URL) and, for conversation audio, **Personal communications**. If explicitly limited to off-device collection, none is transmitted.
- 現行フォームの収集定義は申請時に要確認。ローカル利用を含む場合は上記3候補を確認。マイク入力・機器IDは専用欄の有無を確認し、識別子が PII に含まれる場合は追加。本人特定や生体認証、履歴一覧の取得はしない。自由記入欄にも一時取得と保存期間を明記し、区分不明なら申請前にストアに照会する。

## Links and submission notes / 登録メモ

- Support / サポート候補 https://github.com/dj-kata/chrome-tab-audio-manager/issues
- Privacy / ポリシー候補 https://github.com/dj-kata/chrome-tab-audio-manager/blob/main/PRIVACY.md
- [Name](https://developer.chrome.com/docs/extensions/reference/manifest/name) ≤75、[Summary](https://developer.chrome.com/docs/extensions/reference/manifest/description) ≤132 文字。現行ZIPは英語固定。[掲載手順](https://developer.chrome.com/docs/webstore/cws-dashboard-listing)では詳細説明の数値上限を確認できないため管理画面のカウンターを優先。日本語掲載は必要に応じ _locales と default_locale を整備して再梱包する。
- [Images](https://developer.chrome.com/docs/webstore/images) に従い store-assets の透過128px、440×280、1280×800の3案を用意。スクリーンは実ファイルを Chromium で描画し架空のタブ・機器・状態を注入した合成見本。実機未撮影。公開前に [撮影手順](manual-test.md) で差し替える。スクリーン1〜5枚、1400×560は任意。
- [Developer Program Policies](https://developer.chrome.com/docs/webstore/program-policies/policies) · [User data FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq) · [Privacy fields](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy)
