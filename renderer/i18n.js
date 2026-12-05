// 多言語対応：日本語の文をキーにして、各言語の訳を引く。{name} のような部分は後から埋める。
// 並び：[英語, 韓国語, 中国語(簡体), 中国語(繁体)]
(function (root) {
  'use strict';
  const LANGS = [
    { code: 'ja', label: '日本語' },
    { code: 'en', label: 'English' },
    { code: 'ko', label: '한국어' },
    { code: 'zh-CN', label: '简体中文' },
    { code: 'zh-TW', label: '繁體中文' },
  ];
  const D = {
    // --- アプリ名・共通 ---
    '改変': ['Avatar ', '아바타 ', '换装', '換裝'],
    'クローゼット': ['Closet', '클로젯', '衣橱', '衣櫥'],
    'VRC改変アセット管理': ['VRC Avatar Closet', 'VRC 아바타 클로젯', 'VRC 换装衣橱', 'VRC 換裝衣櫥'],
    'アバター': ['Avatars', '아바타', '模型', '模型'],
    'アセット': ['Assets', '에셋', '素材', '素材'],
    '⚙ 設定': ['⚙ Settings', '⚙ 설정', '⚙ 设置', '⚙ 設定'],
    '設定': ['Settings', '설정', '设置', '設定'],
    'データの保存場所': ['Data folder', '데이터 저장 위치', '数据保存位置', '資料儲存位置'],
    '検索（名前・素体・ショップ・タグ）': ['Search (name, base, shop, tag)', '검색 (이름·베이스·샵·태그)', '搜索（名称・素体・店铺・标签）', '搜尋（名稱・素體・商店・標籤）'],
    '＋ 追加': ['＋ Add', '＋ 추가', '＋ 添加', '＋ 新增'],
    'ここにドロップでアセット登録': ['Drop here to add an asset', '여기에 드롭해서 에셋 등록', '拖放到此处以添加素材', '拖放到此處以新增素材'],
    'すべての種類': ['All types', '모든 종류', '全部类型', '全部類型'],
    '保存に失敗しました': ['Failed to save', '저장에 실패했습니다', '保存失败', '儲存失敗'],
    '保存しました': ['Saved', '저장했습니다', '已保存', '已儲存'],
    '設定を保存しました': ['Settings saved', '설정을 저장했습니다', '设置已保存', '設定已儲存'],
    '見つかりませんでした': ['No results', '찾을 수 없습니다', '没有找到', '找不到'],
    '編集': ['Edit', '편집', '编辑', '編輯'],
    '削除': ['Delete', '삭제', '删除', '刪除'],
    'キャンセル': ['Cancel', '취소', '取消', '取消'],
    '保存': ['Save', '저장', '保存', '儲存'],
    '決定': ['OK', '확인', '确定', '確定'],
    '変更': ['Change', '변경', '更改', '變更'],
    '開く': ['Open', '열기', '打开', '開啟'],
    '未設定': ['Not set', '미설정', '未设置', '未設定'],

    // --- カテゴリ ---
    '衣装': ['Outfit', '의상', '服装', '服裝'],
    '髪': ['Hair', '헤어', '发型', '髮型'],
    'メイク・テクスチャ': ['Makeup / Texture', '메이크업·텍스처', '妆容・贴图', '妝容・貼圖'],
    'アクセサリー': ['Accessory', '액세서리', '饰品', '飾品'],
    '小物・ギミック': ['Props / Gimmick', '소품·기믹', '小物・机关', '小物・機關'],
    'シェーダー・ツール': ['Shader / Tool', '셰이더·툴', '着色器・工具', '著色器・工具'],
    'その他': ['Other', '기타', '其他', '其他'],

    // --- 一覧 ---
    '素体未設定': ['No base set', '베이스 미설정', '未设置素体', '未設定素體'],
    'ショップ未設定': ['No shop set', '샵 미설정', '未设置店铺', '未設定商店'],
    '使用': ['Used', '사용', '使用', '使用'],
    'まだアバターがありません。<br>右上の「＋ 追加」から改変アバターを登録しましょう。': ['No avatars yet.<br>Use “＋ Add” at the top right to register your edited avatar.', '아직 아바타가 없습니다.<br>오른쪽 위의 「＋ 추가」로 개변한 아바타를 등록해 보세요.', '还没有模型。<br>点击右上角的「＋ 添加」登记你换装后的模型吧。', '還沒有模型。<br>點擊右上角的「＋ 新增」登錄你換裝後的模型吧。'],
    'まだアセットがありません。<br>「＋ 追加」か、unitypackage や zip をこの画面にドラッグ&ドロップで登録できます。': ['No assets yet.<br>Use “＋ Add”, or drag & drop a unitypackage or zip onto this window.', '아직 에셋이 없습니다.<br>「＋ 추가」를 누르거나 unitypackage・zip을 이 화면에 드래그&드롭하세요.', '还没有素材。<br>点击「＋ 添加」，或把 unitypackage、zip 拖放到此窗口即可登记。', '還沒有素材。<br>點擊「＋ 新增」，或把 unitypackage、zip 拖放到此視窗即可登錄。'],

    // --- 詳細 ---
    '素体：': ['Base: ', '베이스: ', '素体：', '素體：'],
    '対応素体：': ['Compatible: ', '대응 베이스: ', '适配素体：', '適配素體：'],
    '使用アセットをコピー': ['Copy asset list', '사용 에셋 복사', '复制素材清单', '複製素材清單'],
    '使っているアセット（{n}）': ['Assets in use ({n})', '사용 중인 에셋 ({n})', '使用的素材（{n}）', '使用的素材（{n}）'],
    '＋ 紐づけ': ['＋ Link', '＋ 연결', '＋ 关联', '＋ 關聯'],
    'BOOTHを開く': ['Open BOOTH', 'BOOTH 열기', '打开 BOOTH', '開啟 BOOTH'],
    'フォルダを開く': ['Open folder', '폴더 열기', '打开文件夹', '開啟資料夾'],
    '紐づけを外す': ['Unlink', '연결 해제', '取消关联', '取消關聯'],
    'まだ紐づいていません。「＋ 紐づけ」から選べます。': ['Nothing linked yet. Choose with “＋ Link”.', '아직 연결된 에셋이 없습니다. 「＋ 연결」에서 고를 수 있어요.', '尚未关联。可以从「＋ 关联」中选择。', '尚未關聯。可以從「＋ 關聯」中選擇。'],
    '🔗 BOOTH/ショップを開く': ['🔗 Open BOOTH / shop', '🔗 BOOTH/샵 열기', '🔗 打开 BOOTH/店铺', '🔗 開啟 BOOTH/商店'],
    '📁 フォルダを開く': ['📁 Open folder', '📁 폴더 열기', '📁 打开文件夹', '📁 開啟資料夾'],
    '📦 専用フォルダへ移動': ['📦 Move to library', '📦 전용 폴더로 이동', '📦 移到专用文件夹', '📦 移到專用資料夾'],
    '⚠ 見つかりません：': ['⚠ Not found: ', '⚠ 찾을 수 없음: ', '⚠ 找不到：', '⚠ 找不到：'],
    '使っているアバター（{n}）': ['Used by avatars ({n})', '사용 중인 아바타 ({n})', '使用它的模型（{n}）', '使用它的模型（{n}）'],
    'どのアバターにも使われていません。': ['Not used by any avatar.', '어떤 아바타에도 사용되지 않았습니다.', '没有模型使用它。', '沒有模型使用它。'],
    '「{name}」のファイルを専用フォルダへ移動しますか？': ['Move the files of “{name}” to the library folder?', '「{name}」의 파일을 전용 폴더로 이동할까요?', '要把「{name}」的文件移到专用文件夹吗？', '要把「{name}」的檔案移到專用資料夾嗎？'],
    'クリップボードにコピーしました': ['Copied to clipboard', '클립보드에 복사했습니다', '已复制到剪贴板', '已複製到剪貼簿'],

    // --- フォーム ---
    'アバターを編集': ['Edit avatar', '아바타 편집', '编辑模型', '編輯模型'],
    'アバターを追加': ['Add avatar', '아바타 추가', '添加模型', '新增模型'],
    '名前（改変の呼び名）': ['Name (what you call this edit)', '이름 (개변의 호칭)', '名称（这套换装的叫法）', '名稱（這套換裝的叫法）'],
    '例：黒ドレス舞夜': ['e.g. Black dress Maya', '예: 검은 드레스 마이요', '例：黑裙舞夜', '例：黑裙舞夜'],
    '素体': ['Base avatar', '베이스', '素体', '素體'],
    '例：舞夜': ['e.g. Maya', '예: 마이요', '例：舞夜', '例：舞夜'],
    'メモ（改変のポイント、Blueprint IDなど）': ['Memo (edit notes, Blueprint ID, etc.)', '메모 (개변 포인트, Blueprint ID 등)', '备注（换装要点、Blueprint ID 等）', '備註（換裝重點、Blueprint ID 等）'],
    'アセットを編集': ['Edit asset', '에셋 편집', '编辑素材', '編輯素材'],
    'アセットを追加': ['Add asset', '에셋 추가', '添加素材', '新增素材'],
    'BOOTHで商品を探す': ['Find the item on BOOTH', 'BOOTH에서 상품 찾기', '在 BOOTH 上查找商品', '在 BOOTH 上搜尋商品'],
    '商品名・ショップ名など': ['Item name, shop name…', '상품명·샵 이름 등', '商品名・店铺名等', '商品名・商店名等'],
    '🔍 検索': ['🔍 Search', '🔍 검색', '🔍 搜索', '🔍 搜尋'],
    'アセット名': ['Asset name', '에셋 이름', '素材名称', '素材名稱'],
    '例：〇〇ワンピース': ['e.g. ○○ One-piece', '예: ○○ 원피스', '例：○○连衣裙', '例：○○連身裙'],
    '種類': ['Type', '종류', '类型', '類型'],
    'ショップ名': ['Shop name', '샵 이름', '店铺名', '商店名'],
    'BOOTH / ショップのURL（貼って「取得」で自動入力）': ['BOOTH / shop URL (paste and press “Fetch” to fill in)', 'BOOTH / 샵 URL (붙여넣고 「가져오기」로 자동 입력)', 'BOOTH / 店铺网址（粘贴后按「获取」自动填写）', 'BOOTH / 商店網址（貼上後按「取得」自動填寫）'],
    '取得': ['Fetch', '가져오기', '获取', '取得'],
    'PC上の保存場所（unitypackage・zip・フォルダ）': ['Location on PC (unitypackage, zip, folder)', 'PC 저장 위치 (unitypackage·zip·폴더)', '电脑上的位置（unitypackage・zip・文件夹）', '電腦上的位置（unitypackage・zip・資料夾）'],
    'ドラッグ&ドロップでもOK': ['Drag & drop also works', '드래그&드롭도 OK', '也可以拖放', '也可以拖放'],
    'ファイル': ['File', '파일', '文件', '檔案'],
    'フォルダ': ['Folder', '폴더', '文件夹', '資料夾'],
    '対応素体': ['Compatible bases', '대응 베이스', '适配素体', '適配素體'],
    '例：舞夜, 桔梗': ['e.g. Maya, Kikyo', '예: 마이요, 키쿄', '例：舞夜, 桔梗', '例：舞夜, 桔梗'],
    'タグ（カンマ区切り）': ['Tags (comma separated)', '태그 (쉼표로 구분)', '标签（用逗号分隔）', '標籤（用逗號分隔）'],
    '例：黒, 地雷系': ['e.g. black, gothic', '예: 블랙, 지뢰계', '例：黑色, 地雷系', '例：黑色, 地雷系'],
    'メモ': ['Memo', '메모', '备注', '備註'],
    'サムネイル画像': ['Thumbnail', '썸네일 이미지', '缩略图', '縮圖'],
    '画像を選ぶ': ['Choose image', '이미지 선택', '选择图片', '選擇圖片'],
    '外す': ['Remove', '제거', '移除', '移除'],
    'VRChatのスクショなどをドロップしてもOK': ['You can also drop a VRChat screenshot', 'VRChat 스크린샷 등을 드롭해도 OK', '也可以拖放 VRChat 截图等', '也可以拖放 VRChat 截圖等'],
    '「{name}」を削除しますか？\n（PC上のファイルは消えません）': ['Delete “{name}”?\n(Files on your PC will not be deleted)', '「{name}」을(를) 삭제할까요?\n(PC의 파일은 지워지지 않습니다)', '要删除「{name}」吗？\n（电脑上的文件不会被删除）', '要刪除「{name}」嗎？\n（電腦上的檔案不會被刪除）'],

    // --- 紐づけ ---
    '先に「アセット」タブでアセットを登録してください': ['Register assets in the “Assets” tab first', '먼저 「에셋」 탭에서 에셋을 등록해 주세요', '请先在「素材」页登记素材', '請先在「素材」頁登錄素材'],
    '「{name}」に使っているアセット': ['Assets used on “{name}”', '「{name}」에 사용 중인 에셋', '「{name}」使用的素材', '「{name}」使用的素材'],
    '絞り込み': ['Filter', '필터', '筛选', '篩選'],
    '対応：': ['Fits: ', '대응: ', '适配：', '適配：'],
    '画像は追加・編集画面にドロップしてください': ['Drop images onto the add/edit window', '이미지는 추가·편집 화면에 드롭해 주세요', '请把图片拖放到添加/编辑窗口', '請把圖片拖放到新增/編輯視窗'],

    // --- BOOTH検索 ---
    '🔍 BOOTHを検索中…（{kw}）': ['🔍 Searching BOOTH… ({kw})', '🔍 BOOTH 검색 중… ({kw})', '🔍 正在搜索 BOOTH…（{kw}）', '🔍 正在搜尋 BOOTH…（{kw}）'],
    '下の欄に手入力してください。': ['Please fill in the fields below manually.', '아래 칸에 직접 입력해 주세요.', '请在下方手动填写。', '請在下方手動填寫。'],
    '見つかりませんでした。検索ワードを変えて検索するか、BOOTHのURLを貼って「取得」、または手入力してください。': ['Nothing found. Try other keywords, paste the BOOTH URL and press “Fetch”, or fill in manually.', '찾을 수 없습니다. 검색어를 바꾸거나, BOOTH URL을 붙여넣고 「가져오기」를 누르거나, 직접 입력해 주세요.', '没有找到。请换个关键词搜索、粘贴 BOOTH 网址后按「获取」，或手动填写。', '找不到。請換個關鍵字搜尋、貼上 BOOTH 網址後按「取得」，或手動填寫。'],
    '商品名が一致する候補はありませんでした（「{kw}」の人気順）。違う場合は検索ワードを変えるか、URLを貼って「取得」してください': ['No item names matched (popular results for “{kw}”). If it’s not here, change the keywords or paste the URL and press “Fetch”.', '상품명이 일치하는 후보가 없습니다 (「{kw}」 인기순). 없으면 검색어를 바꾸거나 URL을 붙여넣고 「가져오기」를 눌러 주세요.', '没有名称匹配的商品（「{kw}」的热门结果）。若不在其中，请换关键词或粘贴网址后按「获取」。', '沒有名稱相符的商品（「{kw}」的熱門結果）。若不在其中，請換關鍵字或貼上網址後按「取得」。'],
    '一致しそうな順に並べています：使っている商品を選んでください': ['Sorted by best match — pick the item you use', '일치도가 높은 순서입니다: 사용 중인 상품을 골라 주세요', '按匹配度排序：请选择你使用的商品', '依符合度排序：請選擇你使用的商品'],
    'ブラウザで確認': ['Check in browser', '브라우저에서 확인', '在浏览器中查看', '在瀏覽器中查看'],
    'これ': ['This one', '이거', '就是它', '就是它'],
    'BOOTHの商品URLを貼ってください': ['Paste a BOOTH item URL', 'BOOTH 상품 URL을 붙여넣어 주세요', '请粘贴 BOOTH 商品网址', '請貼上 BOOTH 商品網址'],
    '商品情報を取得中…': ['Fetching item info…', '상품 정보를 가져오는 중…', '正在获取商品信息…', '正在取得商品資訊…'],
    '取得した商品': ['Fetched item', '가져온 상품', '已获取的商品', '已取得的商品'],
    'BOOTHの情報を入力しました': ['Filled in from BOOTH', 'BOOTH 정보를 입력했습니다', '已填入 BOOTH 信息', '已填入 BOOTH 資訊'],

    // --- 専用フォルダ ---
    'すでに専用フォルダに入っています': ['Already in the library folder', '이미 전용 폴더에 있습니다', '已经在专用文件夹中', '已經在專用資料夾中'],
    '📦 専用フォルダに移動しました': ['📦 Moved to the library folder', '📦 전용 폴더로 이동했습니다', '📦 已移到专用文件夹', '📦 已移到專用資料夾'],

    // --- アップデート ---
    '⬇ 新しいバージョン{v}をダウンロード中…{p}': ['⬇ Downloading new version{v}…{p}', '⬇ 새 버전{v} 다운로드 중…{p}', '⬇ 正在下载新版本{v}…{p}', '⬇ 正在下載新版本{v}…{p}'],
    '✨ v{v} の準備ができました': ['✨ v{v} is ready', '✨ v{v} 준비 완료', '✨ v{v} 已准备好', '✨ v{v} 已準備好'],
    '再起動して更新': ['Restart to update', '재시작해서 업데이트', '重启并更新', '重新啟動並更新'],
    'あとで（終了時に更新されます）': ['Later (updates when you quit)', '나중에 (종료할 때 업데이트됩니다)', '稍后（退出时更新）', '稍後（結束時更新）'],
    '確認中…': ['Checking…', '확인 중…', '检查中…', '檢查中…'],
    '最新版です': ['You’re up to date', '최신 버전입니다', '已是最新版本', '已是最新版本'],
    'ダウンロード中…': ['Downloading…', '다운로드 중…', '下载中…', '下載中…'],
    'ダウンロード中… {p}%': ['Downloading… {p}%', '다운로드 중… {p}%', '下载中… {p}%', '下載中… {p}%'],
    'v{v} をダウンロード済み（再起動で更新）': ['v{v} downloaded (restart to update)', 'v{v} 다운로드 완료 (재시작하면 업데이트)', '已下载 v{v}（重启后更新）', '已下載 v{v}（重新啟動後更新）'],
    '確認できませんでした：': ['Couldn’t check: ', '확인하지 못했습니다: ', '无法检查：', '無法檢查：'],

    // --- 設定画面 ---
    '言語 / Language': ['Language', '언어 / Language', '语言 / Language', '語言 / Language'],
    'テーマ': ['Theme', '테마', '主题', '主題'],
    'さくら（標準）': ['Sakura (default)', '사쿠라 (기본)', '樱花（默认）', '櫻花（預設）'],
    'ミッドナイト': ['Midnight', '미드나이트', '午夜', '午夜'],
    'ミント': ['Mint', '민트', '薄荷', '薄荷'],
    'ゴシック': ['Gothic', '고딕', '哥特', '哥德'],
    'ミルク（明るい）': ['Milk (light)', '밀크 (밝음)', '牛奶（亮色）', '牛奶（亮色）'],
    'スカイ（明るい）': ['Sky (light)', '스카이 (밝음)', '天空（亮色）', '天空（亮色）'],
    'ラテ（明るい）': ['Latte (light)', '라떼 (밝음)', '拿铁（亮色）', '拿鐵（亮色）'],
    'パステル': ['Pastel', '파스텔', '粉彩', '粉彩'],
    '色を細かく変える（テーマの上書き）': ['Fine-tune colors (overrides the theme)', '색상 세부 조정 (테마 덮어쓰기)', '细调颜色（覆盖主题）', '細調顏色（覆蓋主題）'],
    '背景': ['Background', '배경', '背景', '背景'],
    'パネル': ['Panel', '패널', '面板', '面板'],
    'パネル(濃)': ['Panel (dark)', '패널 (진함)', '面板（深）', '面板（深）'],
    '文字': ['Text', '글자', '文字', '文字'],
    '薄い文字': ['Sub text', '연한 글자', '浅色文字', '淺色文字'],
    'メイン色': ['Main color', '메인 색', '主色', '主色'],
    'サブ色': ['Sub color', '서브 색', '副色', '副色'],
    '枠線': ['Border', '테두리', '边框', '邊框'],
    '色の上書きをリセット': ['Reset color overrides', '색상 덮어쓰기 초기화', '重置颜色覆盖', '重設顏色覆蓋'],
    'フォント': ['Font', '글꼴', '字体', '字型'],
    '游ゴシック UI（標準）': ['Yu Gothic UI (default)', 'Yu Gothic UI (기본)', 'Yu Gothic UI（默认）', 'Yu Gothic UI（預設）'],
    'メイリオ': ['Meiryo', 'Meiryo', 'Meiryo', 'Meiryo'],
    'BIZ UDPゴシック': ['BIZ UDPGothic', 'BIZ UDPGothic', 'BIZ UDPGothic', 'BIZ UDPGothic'],
    'UDデジタル教科書体': ['UD Digi Kyokasho', 'UD Digi Kyokasho', 'UD Digi Kyokasho', 'UD Digi Kyokasho'],
    '游明朝': ['Yu Mincho', 'Yu Mincho', 'Yu Mincho', 'Yu Mincho'],
    'MS Pゴシック': ['MS PGothic', 'MS PGothic', 'MS PGothic', 'MS PGothic'],
    'Segoe UI（英字）': ['Segoe UI', 'Segoe UI', 'Segoe UI', 'Segoe UI'],
    'マルゴシック（韓国語）': ['Malgun Gothic (Korean)', '맑은 고딕', 'Malgun Gothic（韩文）', 'Malgun Gothic（韓文）'],
    'Microsoft YaHei（簡体字）': ['Microsoft YaHei (Simplified Chinese)', 'Microsoft YaHei (중국어 간체)', '微软雅黑', 'Microsoft YaHei（簡體）'],
    'Microsoft JhengHei（繁体字）': ['Microsoft JhengHei (Traditional Chinese)', 'Microsoft JhengHei (중국어 번체)', 'Microsoft JhengHei（繁体）', '微軟正黑體'],
    'その他（名前を入力）': ['Other (enter name)', '기타 (이름 입력)', '其他（输入名称）', '其他（輸入名稱）'],
    'フォント名（PCに入っているもの）': ['Font name (installed on your PC)', '글꼴 이름 (PC에 설치된 것)', '字体名称（电脑上已安装的）', '字型名稱（電腦上已安裝的）'],
    '例：M PLUS Rounded 1c': ['e.g. M PLUS Rounded 1c', '예: M PLUS Rounded 1c', '例：M PLUS Rounded 1c', '例：M PLUS Rounded 1c'],
    'あいうえお アセット 改変 Avatar 123 — このフォントで表示されます': ['Aa あいう 가나다 汉字 123 — preview of this font', '가나다 Aa あいう 汉字 123 — 이 글꼴로 표시됩니다', '汉字 Aa あいう 가나다 123 — 将以此字体显示', '漢字 Aa あいう 가나다 123 — 將以此字型顯示'],
    '文字・UIの大きさ：': ['Text & UI size: ', '글자·UI 크기: ', '文字・界面大小：', '文字・介面大小：'],
    'カードの大きさ：': ['Card size: ', '카드 크기: ', '卡片大小：', '卡片大小：'],
    'BOOTH検索': ['BOOTH search', 'BOOTH 검색', 'BOOTH 搜索', 'BOOTH 搜尋'],
    'R18商品も検索する（18歳以上の方のみ）': ['Include R18 items in search (18+ only)', 'R18 상품도 검색 (18세 이상만)', '搜索时包含 R18 商品（仅限 18 岁以上）', '搜尋時包含 R18 商品（僅限 18 歲以上）'],
    'R18商品を検索に含めます。\nあなたは18歳以上ですか？': ['R18 items will be included in search.\nAre you 18 or older?', 'R18 상품을 검색에 포함합니다.\n18세 이상입니까?', '搜索将包含 R18 商品。\n你已年满 18 岁吗？', '搜尋將包含 R18 商品。\n你已年滿 18 歲嗎？'],
    'ファイルの整理': ['File organizing', '파일 정리', '文件整理', '檔案整理'],
    '追加したファイルを専用フォルダに移動する': ['Move added files into the library folder', '추가한 파일을 전용 폴더로 이동', '将添加的文件移到专用文件夹', '將新增的檔案移到專用資料夾'],
    '専用フォルダ（この中に「種類 ＞ アセット名」のフォルダで整理されます）': ['Library folder (files are sorted into “Type > Asset name” folders)', '전용 폴더 (이 안에 「종류 > 에셋 이름」 폴더로 정리됩니다)', '专用文件夹（会按「类型 > 素材名称」整理）', '專用資料夾（會依「類型 > 素材名稱」整理）'],
    'アップデート': ['Updates', '업데이트', '更新', '更新'],
    '現在のバージョン：': ['Current version: ', '현재 버전: ', '当前版本：', '目前版本：'],
    '更新を確認': ['Check for updates', '업데이트 확인', '检查更新', '檢查更新'],
    '新しい版は起動時に自動で確認・ダウンロードされます。': ['New versions are checked and downloaded automatically at startup.', '새 버전은 실행할 때 자동으로 확인·다운로드됩니다.', '启动时会自动检查并下载新版本。', '啟動時會自動檢查並下載新版本。'],
    'すべて初期設定に戻す': ['Reset everything', '모두 초기 설정으로', '全部恢复默认', '全部恢復預設'],

    // --- アプリ本体（main.js）のメッセージ ---
    'パスが空です': ['The path is empty', '경로가 비어 있습니다', '路径为空', '路徑為空'],
    '見つかりません（移動・削除された可能性があります）': ['Not found (it may have been moved or deleted)', '찾을 수 없습니다 (이동·삭제되었을 수 있습니다)', '找不到（可能已被移动或删除）', '找不到（可能已被移動或刪除）'],
    '画像を選択': ['Choose an image', '이미지 선택', '选择图片', '選擇圖片'],
    '画像': ['Images', '이미지', '图片', '圖片'],
    'フォルダを選択': ['Choose a folder', '폴더 선택', '选择文件夹', '選擇資料夾'],
    'ファイルを選択': ['Choose a file', '파일 선택', '选择文件', '選擇檔案'],
    'BOOTHに接続できませんでした（{msg}）': ['Couldn’t connect to BOOTH ({msg})', 'BOOTH에 연결하지 못했습니다 ({msg})', '无法连接 BOOTH（{msg}）', '無法連線 BOOTH（{msg}）'],
    'R18の年齢確認を通過できませんでした': ['Couldn’t pass the BOOTH R18 age check', 'R18 연령 확인을 통과하지 못했습니다', '未能通过 R18 年龄确认', '未能通過 R18 年齡確認'],
    'BOOTHの商品URLではないようです': ['This doesn’t look like a BOOTH item URL', 'BOOTH 상품 URL이 아닌 것 같습니다', '这似乎不是 BOOTH 商品网址', '這似乎不是 BOOTH 商品網址'],
    '商品情報を取得できませんでした（{msg}）': ['Couldn’t fetch item info ({msg})', '상품 정보를 가져오지 못했습니다 ({msg})', '无法获取商品信息（{msg}）', '無法取得商品資訊（{msg}）'],
    '元のファイルが見つかりません': ['The original file was not found', '원본 파일을 찾을 수 없습니다', '找不到原文件', '找不到原始檔案'],
    '専用フォルダを含むフォルダは移動できません': ['A folder that contains the library folder can’t be moved', '전용 폴더를 포함한 폴더는 이동할 수 없습니다', '无法移动包含专用文件夹的文件夹', '無法移動包含專用資料夾的資料夾'],
    'ファイルが使用中のため移動できませんでした（Unityなどで開いていないか確認してください）': ['The file is in use and couldn’t be moved (check that it isn’t open in Unity, etc.)', '파일이 사용 중이라 이동하지 못했습니다 (Unity 등에서 열려 있지 않은지 확인해 주세요)', '文件正在使用，无法移动（请确认是否在 Unity 等软件中打开）', '檔案正在使用，無法移動（請確認是否在 Unity 等軟體中開啟）'],
    '移動できませんでした（{msg}）': ['Couldn’t move ({msg})', '이동하지 못했습니다 ({msg})', '无法移动（{msg}）', '無法移動（{msg}）'],
    'インストール版でのみ使えます': ['Only available in the installed version', '설치판에서만 사용할 수 있습니다', '仅安装版可用', '僅安裝版可用'],
    '更新機能を読み込めませんでした': ['Couldn’t load the updater', '업데이트 기능을 불러오지 못했습니다', '无法加载更新功能', '無法載入更新功能'],
    // --- KonoAsset 引き継ぎ ---
    'アバター素体': ['Base avatar', '아바타 베이스', '模型素体', '模型素體'],
    '引き継ぎ': ['Import', '가져오기', '迁移', '遷移'],
    'KonoAssetから取り込む': ['Import from KonoAsset', 'KonoAsset에서 가져오기', '从 KonoAsset 导入', '從 KonoAsset 匯入'],
    'KonoAssetから引き継ぐ': ['Import from KonoAsset', 'KonoAsset에서 가져오기', '从 KonoAsset 迁移', '從 KonoAsset 遷移'],
    'KonoAssetのデータフォルダ': ['KonoAsset data folder', 'KonoAsset 데이터 폴더', 'KonoAsset 数据文件夹', 'KonoAsset 資料資料夾'],
    '見つかりませんでした。KonoAssetのデータフォルダ（metadata フォルダが入っている場所）を選んでください。': ['Not found. Choose the KonoAsset data folder (the one that contains the “metadata” folder).', '찾을 수 없습니다. KonoAsset 데이터 폴더(metadata 폴더가 들어 있는 곳)를 선택해 주세요.', '没有找到。请选择 KonoAsset 的数据文件夹（包含 metadata 文件夹的位置）。', '找不到。請選擇 KonoAsset 的資料資料夾（包含 metadata 資料夾的位置）。'],
    'アバター素体：{n}件': ['Base avatars: {n}', '아바타 베이스: {n}개', '模型素体：{n} 个', '模型素體：{n} 個'],
    '衣装・髪・アクセなど：{n}件': ['Outfits, hair, accessories, etc.: {n}', '의상·헤어·액세서리 등: {n}개', '服装・发型・饰品等：{n} 个', '服裝・髮型・飾品等：{n} 個'],
    'その他：{n}件': ['Other: {n}', '기타: {n}개', '其他：{n} 个', '其他：{n} 個'],
    'ワールド用アセットも取り込む': ['Also import world assets', '월드용 에셋도 가져오기', '也导入世界用素材', '也匯入世界用素材'],
    '取り込み済みのもの（{n}件）はスキップします': ['{n} already imported item(s) will be skipped', '이미 가져온 항목({n}개)은 건너뜁니다', '已导入的 {n} 个将被跳过', '已匯入的 {n} 個將被略過'],
    'ファイル本体はKonoAssetのフォルダに置いたまま、その場所を登録します。': ['Files stay in the KonoAsset folder; only their location is registered.', '파일 본체는 KonoAsset 폴더에 그대로 두고 위치만 등록합니다.', '文件本体保留在 KonoAsset 文件夹中，只登记其位置。', '檔案本體保留在 KonoAsset 資料夾中，只登錄其位置。'],
    '取り込む': ['Import', '가져오기', '导入', '匯入'],
    '取り込み中… {i}/{n}': ['Importing… {i}/{n}', '가져오는 중… {i}/{n}', '导入中… {i}/{n}', '匯入中… {i}/{n}'],
    '{n}件を取り込みました': ['Imported {n} item(s)', '{n}개를 가져왔습니다', '已导入 {n} 个', '已匯入 {n} 個'],
    'KonoAssetのデータが見つかりません（metadata フォルダがありません）': ['KonoAsset data not found (no “metadata” folder)', 'KonoAsset 데이터를 찾을 수 없습니다 (metadata 폴더 없음)', '找不到 KonoAsset 数据（没有 metadata 文件夹）', '找不到 KonoAsset 資料（沒有 metadata 資料夾）'],
    'KonoAssetのデータを読み込めませんでした（{msg}）': ['Couldn’t read KonoAsset data ({msg})', 'KonoAsset 데이터를 읽지 못했습니다 ({msg})', '无法读取 KonoAsset 数据（{msg}）', '無法讀取 KonoAsset 資料（{msg}）'],
  };
  const IDX = { en: 0, ko: 1, 'zh-CN': 2, 'zh-TW': 3 };
  let lang = 'ja';

  function pickLang(code) {
    code = String(code || '').toLowerCase();
    if (code.startsWith('ja')) return 'ja';
    if (code.startsWith('ko')) return 'ko';
    if (code === 'zh-tw' || code === 'zh-hk' || code.startsWith('zh-hant')) return 'zh-TW';
    if (code.startsWith('zh')) return 'zh-CN';
    return 'en';
  }
  function setLang(code) { lang = LANGS.some((l) => l.code === code) ? code : pickLang(code); return lang; }
  function getLang() { return lang; }
  function t(key, vars) {
    let s = key;
    if (lang !== 'ja' && D[key]) s = D[key][IDX[lang]] ?? key;
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
    return s;
  }
  const api = { LANGS, t, setLang, getLang, pickLang, keys: () => Object.keys(D) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.I18N = api;
})(typeof window !== 'undefined' ? window : globalThis);
