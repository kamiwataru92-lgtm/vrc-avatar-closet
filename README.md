# 改変クローゼット

VRChatの改変アバターと、使っている服・髪・メイクなどのアセットを登録・管理するWindowsアプリです。

- アバターごとに使っているアセットを一覧表示
- unitypackage / zip をドロップすると BOOTH を自動検索して商品情報を入力
- 追加したファイルを専用フォルダ（ドキュメント\改変クローゼット）に自動整理
- テーマ・色・フォントのカスタマイズ
- 自動アップデート（GitHub Releases）

## ダウンロード
[Releases](../../releases/latest) から `KaihenCloset-Setup-x.y.z.exe` をダウンロードして実行してください。

## 開発
```
npm install
npm start
```

## リリース手順
`package.json` の version を上げてコミットし、同じ番号のタグを push すると GitHub Actions がインストーラーを作って公開します。
```
git tag v0.5.1
git push origin main --tags
```
