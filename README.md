# 改変クローゼット

VRChatの改変アバターと、使っている服・髪・メイクなどのアセットを登録・管理するWindowsアプリです。

- アバターごとに使っているアセットを一覧表示（キメラ：頭と体で別の素体も登録可）
- 改変アバターを unitypackage で保存・登録（Unity 用スクリプトで書き出し）。Unity プロジェクトの容量も表示
- 顔・体のシェイプキーをプリセットとして登録し、別のアバターに使い回し
- 顔・体のシェイプキーを保存（同梱の Unity 用スクリプトでコピー／貼り付け）
- unitypackage / zip をドロップすると BOOTH を自動検索して商品情報を入力
- 追加したファイルを専用フォルダ（ドキュメント\改変クローゼット）に自動整理
- テーマ・色・フォントのカスタマイズ
- 自動アップデート（GitHub Releases）
- KonoAsset からの引き継ぎ（設定 → 引き継ぎ。ファイルは KonoAsset の場所のまま参照）
- 多言語対応：日本語 / English / 한국어 / 简体中文 / 繁體中文（初回はPCの言語に合わせて自動選択、設定から変更可）

## ダウンロード
[Releases](../../releases/latest) から `KaihenCloset-Setup-x.y.z.exe` をダウンロードして実行してください。

## 開発
```
npm install
npm start
```

## リリース手順
`package.json` の `version` を上げて main に push すると、GitHub Actions が Windows 用インストーラーを作り、Releases に `v<version>` として公開します。インストール済みのアプリは起動時にこれを見つけて自動で更新されます。
