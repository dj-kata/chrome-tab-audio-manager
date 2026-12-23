# 初回公開と更新

## Codex 実施分
- [x] 1.0.0、MV3、最小Chrome 116、権限と同梱コードを確認
- [x] 自動テスト、ZIP作成・展開・内容検査
- [x] [ポリシー原稿](../PRIVACY.md)、[掲載原稿・申告案](chrome-web-store.md)、画像案と試験表を準備

## 所有者が実施
- [ ] 公開用Googleアカウントに2段階認証を設定し、復旧手段を確認
- [ ] [開発者登録](https://developer.chrome.com/docs/webstore/register)で規約・対象国を確認し、初回のみの登録料を支払う。金額・通貨は登録画面で確認
- [ ] [Developer Dashboard](https://chrome.google.com/webstore/devconsole/) の開発者名、連絡先、メール認証、事業者区分・対象地域の必要情報を確認
- [ ] アイコンの配布権を確認し、[実機試験](manual-test.md)を実施。特にスリープ、機器切断と既定スピーカーへの切替、再接続を記録。実写スクリーンを撮影
- [ ] レビュー後に変更を取り込み、PRIVACY.mdの更新日と連絡先を確認。公開 main のファイルURLをログアウト状態で開く。非公開なら公開用サイトを用意する
- [ ] Pagesを使う場合は公開用ブランチにPRIVACY.mdを置き、先頭にJekyllの空フロントマター（2行の ---）を付ける。Settings → Pages → Deploy from a branch → 公開ブランチの / (root) を選択。公開範囲と https://dj-kata.github.io/chrome-tab-audio-manager/PRIVACY.html の表示を確認
- [ ] manifest.json の版が提出版より新しいことを確認し、リポジトリ直下で node --test と python scripts/package.py を実行。生成ZIPでM21を確認
- [ ] Dashboard の新規アイテムで dist/tab-audio-router-1.0.0.zip をアップロードし、検証結果を確認
- [ ] 掲載文、カテゴリ、サポートURL、128pxアイコン、440×280画像、スクリーンショットを登録。縮小表示と各言語を確認
- [ ] 単一目的、4権限、リモートコードなし、公開済みポリシーURL、データ区分と Limited Use 申告を実際のフォーム・実装と照合
- [ ] 公開範囲（一般公開）、地域、価格、審査用手順を確認。審査後に手動公開する設定を選び、審査申請
- [ ] 承認後、公開期限内に公開操作。ストアから新規インストールし、動作・リンクを再確認
- [ ] 次回は同じアイテムでバージョンを上げ、変更権限・申告・ポリシー・画像を見直し、更新前後のテスト、ZIP差し替え、再審査、公開を実施

[公式公開手順](https://developer.chrome.com/docs/webstore/publish)
