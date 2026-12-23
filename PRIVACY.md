# Tab Audio Router — Privacy policy / プライバシーポリシー

Updated / 更新日 2026-12-23

## English

When you enable or reconnect processing, the extension captures audio from that tab and plays it locally through Web Audio to control volume, stereo pan, limiting and output. This can include private conversations or other sensitive content. It never records, saves or uploads audio. Stop processing or close the tab to end capture.

The popup shows the current tab title. The extension uses the tab ID to manage settings and capture, and checks the URL scheme to reject restricted pages. It does not save titles, URLs or browsing history.

Output names and IDs identify available devices. Where possible a browser picker is used. If unavailable, an optional permission page asks for temporary microphone access only after you click to allow device detection. Chrome may otherwise hide outputs. The extension does not analyze, record, store or send microphone audio. It stops the tracks after enumeration, including on failure. Chrome may retain permission separately. Revoke it in Chrome's microphone site settings.

Chrome storage.session holds volume, pan, limiter, selected output ID and processing intent by tab until tab removal or session end. Stop retains settings. Output names and IDs detected on the permission page are shared across tabs until replaced or session end. Restart Chrome fully, disable, reload or uninstall the extension to clear session data. Local diagnostic console messages include tab numbers, states and error types. Clear the console and delete any exported logs yourself.

The extension makes no external network requests, uses no analytics and shares no data with third parties. Use of information received from Google APIs complies with the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/policies), including Limited Use requirements.

## 日本語

有効化・再接続したタブの音声を取得し、端末内の Web Audio で音量、左右バランス、リミッター、出力先を調整して再生します。通話など機微な内容を含む場合があります。音声の録音・保存・外部送信は行いません。停止ボタンまたはタブを閉じる操作で取得を終了できます。

現在のタブのタイトルを表示し、タブIDで設定と処理を管理します。制限ページの判定にURLの種類を確認します。タイトル、URL、閲覧履歴は保存しません。

出力機器の識別に名前とIDを使います。ブラウザの出力選択機能がない場合、Chrome が非表示にする機器を検出するため、専用ページの許可ボタンを押した場合のみ一時的にマイクアクセスを求めます。マイク音声は解析・録音・保存・送信せず、列挙の成否にかかわらず直後に全トラックを停止します。Chrome が別途保持する許可はマイクのサイト設定で取り消せます。

Chrome の storage.session に音量、パン、リミッター、選択先ID、処理継続の希望をタブ終了またはセッション終了まで保持します。停止後も調整値は残ります。許可ページで検出した出力名とIDは再検出またはセッション終了までタブ間で共有します。Chrome の完全終了、拡張の無効化・再読み込み・削除で消去できます。ローカルの診断コンソールにはタブ番号、状態、例外の種類が表示されます。コンソールやご自身で書き出したログは別途消去してください。

拡張による外部通信、利用分析、第三者提供はありません。Google API から得た情報の利用は上記 Chrome Web Store ユーザーデータポリシーの Limited Use 要件を含む規定に従います。

## Contact / お問い合わせ

[GitHub Issues](https://github.com/dj-kata/chrome-tab-audio-manager/issues) — Public forum. Omit private information. 公開のため個人情報は書き込まないでください。
