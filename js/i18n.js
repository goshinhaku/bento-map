/* =============================================================
   i18n — 语言文件（简体中文 / 日本語 / English）
   所有界面文字集中在此，禁止直接写进页面代码。
   新增文案时三个语言都要补齐；缺失的键会回退到中文，再回退到键名本身。
   ============================================================= */
(function (global) {
  'use strict';

  var DICT = {
    /* ------------------------- 简体中文 ------------------------- */
    zh: {
      'app.name': 'Bento Map',

      'brand.tagline': '附近半价便当',

      'nav.map': '地图',
      'nav.deals': '折扣',
      'nav.alerts': '通知',
      'nav.me': '我的',

      'home.searchPlaceholder': '搜索附近超市 / 便当',
      'home.liveOnline': '实时更新中',
      'home.liveOff': '连接中…',
      'home.liveRetry': '重连中…',
      'home.tabMap': '地图',
      'home.tabList': '列表',
      'home.nearbyTitle': '附近折扣食品',
      'home.sampleTag': '示例数据 · 实时更新',
      'home.empty': '当前范围内暂无折扣信息，试试扩大搜索范围。',
      'home.updatedIdle': '—',
      'home.updated': '{t}更新',
      'home.mapHint': '拖动地图查看，点击标记查看详情',

      'legend.half': '半价及以上',
      'legend.other': '其他折扣',
      'legend.none': '暂无折扣',

      'deals.title': '折扣列表',
      'deals.sort': '排序',
      'deals.onlyHalf': '只看半价',
      'deals.empty': '没有符合条件的折扣，试着放宽筛选条件。',

      'sort.distance': '距离最近',
      'sort.discount': '折扣最高',
      'sort.recent': '最新更新',
      'sort.price': '价格最低',

      'category.all': '全部',
      'category.bento': '便当',
      'category.sushi': '寿司',
      'category.onigiri': '饭团',
      'category.bread': '面包',
      'category.deli': '熟食',
      'category.other': '其他食品',

      'source.community': '用户上报',
      'source.manual': '人工采集',
      'source.partner': '商家提供',
      'source.predict': '系统预测',

      'status.active': '有效',
      'status.expiring': '即将失效',
      'status.expired': '已失效',
      'status.sold_out': '已售罄',

      'card.updated': '{t}更新',
      'card.limited': '数量有限',
      'card.new': '新增',
      'card.expiredTag': '已过期',

      'detail.title': '商品详情',
      'detail.price': '现价',
      'detail.store': '店铺',
      'detail.distance': '距离',
      'detail.category': '类别',
      'detail.source': '信息来源',
      'detail.reportedAt': '发现时间',
      'detail.expiresAt': '失效时间',
      'detail.status': '状态',
      'detail.address': '地址',
      'detail.hours': '营业时间',
      'detail.navigate': '地图导航',
      'detail.report': '纠错 / 举报',

      'report.title': '纠错与举报',
      'report.typePrice': '价格有误',
      'report.typeExpired': '已售罄 / 已失效',
      'report.typeInfo': '店铺或商品信息错误',
      'report.typeAbuse': '不当内容',
      'report.submit': '提交',
      'report.done': '已收到反馈，感谢你的帮助！',

      'form.title': '上报折扣信息',
      'form.store': '店铺',
      'form.storePlaceholder': '例如：マックスバリュ 岡山駅前店',
      'form.storeOther': '＋ 其他店铺（手动输入）',
      'form.newStorePlaceholder': '店铺名称',
      'form.product': '商品名称',
      'form.productPlaceholder': '例如：唐扬鸡块便当',
      'form.category': '商品类别',
      'form.originalPrice': '原价（日元）',
      'form.price': '折扣价（日元）',
      'form.rate': '折扣比例',
      'form.hours': '发现时段',
      'form.photo': '商品照片（可选）',
      'form.photoPick': '选择图片',
      'form.note': '备注（可选）',
      'form.notePlaceholder': '例如：只剩 3 个，18 点以后开始贴半价标签',
      'form.submit': '提交',
      'form.cancel': '取消',
      'form.needStore': '请填写店铺与商品名称',
      'form.needPrice': '请填写正确的价格（折扣价需低于原价）',
      'form.success': '已提交！信息会标注为「用户上报」，审核后展示。',
      'form.disclaimer': '你提交的信息未经核实，将以「用户上报」标注，不会显示为商家官方信息。',

      'area.title': '选择地区',
      'area.useGeo': '使用当前位置',
      'area.locating': '正在定位…',
      'area.geoFail': '定位失败或未授权，请手动选择地区。',
      'area.geoOk': '已定位到当前位置',
      'area.hint': '位置仅用于计算距离，不会被长期保存。',
      'area.preset': '预设地区',

      'alerts.settingsTitle': '通知条件',
      'alerts.stage1': '第一阶段 · 站内通知',
      'alerts.enable': '开启通知',
      'alerts.enableHint': '符合条件的折扣出现时提醒我',
      'alerts.radius': '搜索距离',
      'alerts.minDiscount': '最低折扣比例',
      'alerts.category': '商品类别',
      'alerts.stores': '指定店铺',
      'alerts.hours': '通知时间段',
      'alerts.anyStore': '全部店铺',
      'alerts.listTitle': '通知记录',
      'alerts.markAllRead': '全部已读',
      'alerts.emptyList': '还没有通知。开启通知后，符合条件的折扣会出现在这里。',
      'alerts.pushNote': '浏览器推送（Web Push）将根据设备兼容性与用户授权情况在后续版本开放。',
      'alerts.msg': '{store}（距您 {dist}）出现 {discount} 折扣的{product}，现价 {price} 日元。',
      'alerts.deviceNote': '通知仅保存在本机浏览器中。',

      'me.name': 'Guest 访客',
      'me.guestHint': '未登录 · 数据仅保存在本机',
      'me.signin': '登录',
      'me.signinToast': '账号功能将在第二阶段接入后端后开放。',
      'me.langTitle': '界面语言',
      'me.mapTitle': '地图',
      'me.mapSourceLabel': '地图来源',
      'me.mapOsmLabel': 'OpenStreetMap（开源 · 免 Key）',
      'me.mapTilesLabel': '瓦片配置',
      'me.mapNote': '瓦片地址与署名在 js/config.js 的 osm 段配置；日本境内建议换成国土地理院「地理院タイル」（同样免费免 Key）。',
      'map.tilesFail': '地图瓦片加载失败（网络受限），仅显示店铺位置',
      'me.reportsTitle': '我提交的信息',
      'me.reportsEmpty': '还没有提交记录。点击右下角「＋」可以上报新的折扣。',
      'me.reportPending': '待审核',
      'me.statsTitle': '本机数据',
      'me.statStores': '收录店铺',
      'me.statItems': '有效折扣',
      'me.statRadius': '搜索范围',
      'me.aboutTitle': '关于',
      'me.aboutText': 'Bento Map 是面向在日留学生的折扣食品信息平台。折扣信息由用户上传与人工采集，未经核实的条目会标注来源，请以店内实际情况为准。',
      'me.legalText': '示例数据仅用于功能演示，不代表任何商家的官方信息。',
      'me.reset': '清除本机数据',
      'me.resetConfirm': '清除本机保存的语言、通知设置与提交记录？',
      'me.resetDone': '已清除本机数据',

      'lang.zh': '简体中文',
      'lang.ja': '日本語',
      'lang.en': 'English',
      'lang.switched': '界面语言已切换为 {lang}',

      'time.now': '刚刚',
      'time.minutes': '{n} 分钟前',
      'time.hours': '{n} 小时前',
      'time.days': '{n} 天前',
      'time.inMinutes': '{n} 分钟后',

      'unit.m': '{n} 米',
      'unit.km': '{n} 公里',
      'unit.off': '{n}% OFF',

      'toast.markedRead': '已全部标记为已读',
      'toast.newDeal': '附近有新的折扣信息',
      'toast.offline': '网络已断开，正在使用定时刷新',
      'toast.online': '已恢复实时连接',
      'toast.saved': '设置已保存',
      'toast.close': '关闭'
    },

    /* ------------------------- 日本語 ------------------------- */
    ja: {
      'app.name': 'Bento Map',

      'brand.tagline': '近くの半額弁当',

      'nav.map': 'マップ',
      'nav.deals': '割引',
      'nav.alerts': '通知',
      'nav.me': 'マイ',

      'home.searchPlaceholder': '近くのスーパー・弁当を検索',
      'home.liveOnline': 'リアルタイム更新中',
      'home.liveOff': '接続中…',
      'home.liveRetry': '再接続中…',
      'home.tabMap': 'マップ',
      'home.tabList': 'リスト',
      'home.nearbyTitle': '近くの割引食品',
      'home.sampleTag': 'サンプルデータ · リアルタイム更新',
      'home.empty': 'この範囲に割引情報はありません。検索範囲を広げてみてください。',
      'home.updatedIdle': '—',
      'home.updated': '{t}に更新',
      'home.mapHint': '地図をドラッグ、ピンをタップで詳細',

      'legend.half': '半額以上',
      'legend.other': 'その他の割引',
      'legend.none': '割引なし',

      'deals.title': '割引リスト',
      'deals.sort': '並び順',
      'deals.onlyHalf': '半額のみ',
      'deals.empty': '条件に合う割引がありません。絞り込みを変更してください。',

      'sort.distance': '近い順',
      'sort.discount': '割引率順',
      'sort.recent': '新着順',
      'sort.price': '安い順',

      'category.all': 'すべて',
      'category.bento': '弁当',
      'category.sushi': '寿司',
      'category.onigiri': 'おにぎり',
      'category.bread': 'パン',
      'category.deli': '惣菜',
      'category.other': 'その他食品',

      'source.community': 'ユーザー投稿',
      'source.manual': '現地調査',
      'source.partner': '店舗提供',
      'source.predict': 'システム予測',

      'status.active': '有効',
      'status.expiring': 'まもなく終了',
      'status.expired': '終了',
      'status.sold_out': '売り切れ',

      'card.updated': '{t}更新',
      'card.limited': '数量限定',
      'card.new': '新着',
      'card.expiredTag': '期限切れ',

      'detail.title': '商品詳細',
      'detail.price': '現在価格',
      'detail.store': '店舗',
      'detail.distance': '距離',
      'detail.category': 'カテゴリ',
      'detail.source': '情報元',
      'detail.reportedAt': '発見時刻',
      'detail.expiresAt': '終了予定',
      'detail.status': '状態',
      'detail.address': '住所',
      'detail.hours': '営業時間',
      'detail.navigate': '地図で開く',
      'detail.report': '修正・通報',

      'report.title': '修正・通報',
      'report.typePrice': '価格が違う',
      'report.typeExpired': '売り切れ・終了',
      'report.typeInfo': '店舗・商品情報の誤り',
      'report.typeAbuse': '不適切な内容',
      'report.submit': '送信',
      'report.done': 'ご報告ありがとうございます。',

      'form.title': '割引情報を投稿',
      'form.store': '店舗',
      'form.storePlaceholder': '例：マックスバリュ 岡山駅前店',
      'form.storeOther': '＋ その他の店舗（手入力）',
      'form.newStorePlaceholder': '店舗名',
      'form.product': '商品名',
      'form.productPlaceholder': '例：唐揚げ弁当',
      'form.category': 'カテゴリ',
      'form.originalPrice': '定価（円）',
      'form.price': '割引価格（円）',
      'form.rate': '割引率',
      'form.hours': '発見した時間帯',
      'form.photo': '商品写真（任意）',
      'form.photoPick': '画像を選択',
      'form.note': 'メモ（任意）',
      'form.notePlaceholder': '例：残り3個、18時以降に半額シール',
      'form.submit': '投稿する',
      'form.cancel': 'キャンセル',
      'form.needStore': '店舗名と商品名を入力してください',
      'form.needPrice': '価格を確認してください（割引価格は定価より安く）',
      'form.success': '投稿しました。ユーザー投稿として表示されます。',
      'form.disclaimer': '投稿情報は未検証のため「ユーザー投稿」と表示され、店舗の公式情報としては扱われません。',

      'area.title': 'エリアを選択',
      'area.useGeo': '現在地を使う',
      'area.locating': '位置情報を取得中…',
      'area.geoFail': '位置情報を取得できません。エリアを選択してください。',
      'area.geoOk': '現在地を取得しました',
      'area.hint': '位置情報は距離計算のみに使用し、保存しません。',
      'area.preset': 'よく使うエリア',

      'alerts.settingsTitle': '通知条件',
      'alerts.stage1': 'フェーズ1 · アプリ内通知',
      'alerts.enable': '通知をオン',
      'alerts.enableHint': '条件に合う割引が出たら知らせる',
      'alerts.radius': '検索距離',
      'alerts.minDiscount': '最低割引率',
      'alerts.category': 'カテゴリ',
      'alerts.stores': '店舗指定',
      'alerts.hours': '通知する時間帯',
      'alerts.anyStore': 'すべての店舗',
      'alerts.listTitle': '通知履歴',
      'alerts.markAllRead': 'すべて既読',
      'alerts.emptyList': '通知はまだありません。通知をオンにすると条件に合う割引が表示されます。',
      'alerts.pushNote': 'ブラウザプッシュ通知（Web Push）は端末対応と許可状況に応じて今後提供予定です。',
      'alerts.msg': '{store}（{dist}）で{product}が{discount}割引、現在 {price} 円。',
      'alerts.deviceNote': '通知はこのブラウザ内にのみ保存されます。',

      'me.name': 'ゲスト',
      'me.guestHint': '未ログイン · データはこの端末のみ',
      'me.signin': 'ログイン',
      'me.signinToast': 'アカウント機能はフェーズ2でバックエンド接続後に公開予定です。',
      'me.langTitle': '表示言語',
      'me.mapTitle': '地図',
      'me.mapSourceLabel': '地図データ',
      'me.mapOsmLabel': 'OpenStreetMap（オープン・キー不要）',
      'me.mapTilesLabel': 'タイル設定',
      'me.mapNote': 'タイルURLとクレジットは js/config.js の osm セクションで設定します。日本国内では国土地理院「地理院タイル」への変更がおすすめです（無料・キー不要）。',
      'map.tilesFail': '地図タイルの読み込みに失敗しました（ネットワーク制限）。店舗位置のみ表示します。',
      'me.reportsTitle': '投稿した情報',
      'me.reportsEmpty': '投稿履歴はありません。右下の「＋」から投稿できます。',
      'me.reportPending': '確認待ち',
      'me.statsTitle': 'この端末のデータ',
      'me.statStores': '登録店舗',
      'me.statItems': '有効な割引',
      'me.statRadius': '検索範囲',
      'me.aboutTitle': 'このアプリについて',
      'me.aboutText': 'Bento Map は在日留学生向けの割引食品情報プラットフォームです。情報はユーザー投稿と現地調査によるもので、未検証の情報には情報元を表示します。実際の店舗状況を優先してください。',
      'me.legalText': 'サンプルデータは機能確認用で、店舗の公式情報ではありません。',
      'me.reset': '端末データを削除',
      'me.resetConfirm': '端末に保存された言語・通知設定・投稿履歴を削除しますか？',
      'me.resetDone': '端末データを削除しました',

      'lang.zh': '简体中文',
      'lang.ja': '日本語',
      'lang.en': 'English',
      'lang.switched': '表示言語を {lang} に変更しました',

      'time.now': 'たった今',
      'time.minutes': '{n} 分前',
      'time.hours': '{n} 時間前',
      'time.days': '{n} 日前',
      'time.inMinutes': '{n} 分後',

      'unit.m': '{n} m',
      'unit.km': '{n} km',
      'unit.off': '{n}% OFF',

      'toast.markedRead': 'すべて既読にしました',
      'toast.newDeal': '近くに新しい割引情報があります',
      'toast.offline': 'オフラインです。定期更新に切り替えました',
      'toast.online': 'リアルタイム接続が復帰しました',
      'toast.saved': '設定を保存しました',
      'toast.close': '閉じる'
    },

    /* ------------------------- English ------------------------- */
    en: {
      'app.name': 'Bento Map',

      'brand.tagline': 'Half-price bento nearby',

      'nav.map': 'Map',
      'nav.deals': 'Deals',
      'nav.alerts': 'Alerts',
      'nav.me': 'Me',

      'home.searchPlaceholder': 'Search stores or bento',
      'home.liveOnline': 'Live updating',
      'home.liveOff': 'Connecting…',
      'home.liveRetry': 'Reconnecting…',
      'home.tabMap': 'Map',
      'home.tabList': 'List',
      'home.nearbyTitle': 'Discounted food nearby',
      'home.sampleTag': 'Sample data · live updates',
      'home.empty': 'No discounts in this area yet. Try a wider radius.',
      'home.updatedIdle': '—',
      'home.updated': 'Updated {t}',
      'home.mapHint': 'Drag to explore, tap a pin for details',

      'legend.half': 'Half price or more',
      'legend.other': 'Other discounts',
      'legend.none': 'No discount',

      'deals.title': 'All deals',
      'deals.sort': 'Sort',
      'deals.onlyHalf': 'Half price only',
      'deals.empty': 'No deals match these filters. Try loosening them.',

      'sort.distance': 'Nearest',
      'sort.discount': 'Biggest discount',
      'sort.recent': 'Recently updated',
      'sort.price': 'Lowest price',

      'category.all': 'All',
      'category.bento': 'Bento',
      'category.sushi': 'Sushi',
      'category.onigiri': 'Onigiri',
      'category.bread': 'Bread',
      'category.deli': 'Deli',
      'category.other': 'Other food',

      'source.community': 'User report',
      'source.manual': 'Field checked',
      'source.partner': 'Store provided',
      'source.predict': 'Predicted',

      'status.active': 'Available',
      'status.expiring': 'Ending soon',
      'status.expired': 'Expired',
      'status.sold_out': 'Sold out',

      'card.updated': 'Updated {t}',
      'card.limited': 'Limited stock',
      'card.new': 'New',
      'card.expiredTag': 'Expired',

      'detail.title': 'Deal details',
      'detail.price': 'Now',
      'detail.store': 'Store',
      'detail.distance': 'Distance',
      'detail.category': 'Category',
      'detail.source': 'Source',
      'detail.reportedAt': 'Found at',
      'detail.expiresAt': 'Ends at',
      'detail.status': 'Status',
      'detail.address': 'Address',
      'detail.hours': 'Hours',
      'detail.navigate': 'Open in Maps',
      'detail.report': 'Report an issue',

      'report.title': 'Report an issue',
      'report.typePrice': 'Wrong price',
      'report.typeExpired': 'Sold out / expired',
      'report.typeInfo': 'Wrong store or product info',
      'report.typeAbuse': 'Inappropriate content',
      'report.submit': 'Send',
      'report.done': 'Thanks — your feedback was received.',

      'form.title': 'Submit a deal',
      'form.store': 'Store',
      'form.storePlaceholder': 'e.g. MaxValu Okayama Ekimae',
      'form.storeOther': '＋ Other store (type it)',
      'form.newStorePlaceholder': 'Store name',
      'form.product': 'Product name',
      'form.productPlaceholder': 'e.g. Karaage bento',
      'form.category': 'Category',
      'form.originalPrice': 'Original price (JPY)',
      'form.price': 'Discount price (JPY)',
      'form.rate': 'Discount rate',
      'form.hours': 'Time found',
      'form.photo': 'Photo (optional)',
      'form.photoPick': 'Choose image',
      'form.note': 'Note (optional)',
      'form.notePlaceholder': 'e.g. 3 left, half-price stickers after 6pm',
      'form.submit': 'Submit',
      'form.cancel': 'Cancel',
      'form.needStore': 'Please enter the store and product name',
      'form.needPrice': 'Check the prices (discount price must be lower)',
      'form.success': 'Submitted! It shows as a user report after review.',
      'form.disclaimer': 'User reports are unverified and always labelled by source — never as official store info.',

      'area.title': 'Choose an area',
      'area.useGeo': 'Use my location',
      'area.locating': 'Locating…',
      'area.geoFail': 'Location unavailable. Please pick an area.',
      'area.geoOk': 'Located your position',
      'area.hint': 'Location is used only to compute distance and is never stored.',
      'area.preset': 'Preset areas',

      'alerts.settingsTitle': 'Alert conditions',
      'alerts.stage1': 'Phase 1 · in-app alerts',
      'alerts.enable': 'Enable alerts',
      'alerts.enableHint': 'Notify me when matching deals appear',
      'alerts.radius': 'Distance',
      'alerts.minDiscount': 'Minimum discount',
      'alerts.category': 'Category',
      'alerts.stores': 'Stores',
      'alerts.hours': 'Time window',
      'alerts.anyStore': 'All stores',
      'alerts.listTitle': 'Alert history',
      'alerts.markAllRead': 'Mark all read',
      'alerts.emptyList': 'No alerts yet. Enable alerts and matching deals will show up here.',
      'alerts.pushNote': 'Browser push (Web Push) will arrive in a later release, depending on device support and permission.',
      'alerts.msg': '{store} ({dist} away) has {product} at {discount} off — now ¥{price}.',
      'alerts.deviceNote': 'Alerts are stored in this browser only.',

      'me.name': 'Guest',
      'me.guestHint': 'Not signed in · local data only',
      'me.signin': 'Sign in',
      'me.signinToast': 'Accounts arrive in phase 2 once the backend is connected.',
      'me.langTitle': 'Language',
      'me.mapTitle': 'Map',
      'me.mapSourceLabel': 'Map data',
      'me.mapOsmLabel': 'OpenStreetMap (open · no key)',
      'me.mapTilesLabel': 'Tile config',
      'me.mapNote': 'Tile URL and credit live in the osm section of js/config.js. In Japan, consider switching to GSI tiles (free, no key).',
      'map.tilesFail': 'Map tiles failed to load (network restricted) — showing store positions only.',
      'me.reportsTitle': 'My submissions',
      'me.reportsEmpty': 'No submissions yet. Tap “＋” to report a deal.',
      'me.reportPending': 'Pending review',
      'me.statsTitle': 'Local data',
      'me.statStores': 'Stores',
      'me.statItems': 'Active deals',
      'me.statRadius': 'Radius',
      'me.aboutTitle': 'About',
      'me.aboutText': 'Bento Map is a discount-food platform for international students in Japan. Deals come from user reports and field checks; unverified items are labelled by source. Always trust what you see in store.',
      'me.legalText': 'Sample data is for demo purposes and is not official store information.',
      'me.reset': 'Clear local data',
      'me.resetConfirm': 'Clear saved language, alert settings and submissions?',
      'me.resetDone': 'Local data cleared',

      'lang.zh': '简体中文',
      'lang.ja': '日本語',
      'lang.en': 'English',
      'lang.switched': 'Language switched to {lang}',

      'time.now': 'just now',
      'time.minutes': '{n} min ago',
      'time.hours': '{n} h ago',
      'time.days': '{n} d ago',
      'time.inMinutes': 'in {n} min',

      'unit.m': '{n} m',
      'unit.km': '{n} km',
      'unit.off': '{n}% OFF',

      'toast.markedRead': 'All alerts marked as read',
      'toast.newDeal': 'New discount nearby',
      'toast.offline': 'Offline — switched to polling',
      'toast.online': 'Live connection restored',
      'toast.saved': 'Settings saved',
      'toast.close': 'Close'
    }
  };

  var LANGS = [
    { code: 'zh', short: '中', label: '简体中文' },
    { code: 'ja', short: '日', label: '日本語' },
    { code: 'en', short: 'EN', label: 'English' }
  ];

  var current = 'zh';

  function t(key, vars) {
    var table = DICT[current] || {};
    var fallback = DICT.zh || {};
    var text = table[key];
    if (text === undefined) text = fallback[key];
    if (text === undefined) return key;
    if (!vars) return text;
    return text.replace(/\{(\w+)\}/g, function (m, name) {
      return vars[name] !== undefined ? String(vars[name]) : m;
    });
  }

  function setLang(code) {
    if (!DICT[code]) return current;
    current = code;
    document.documentElement.setAttribute('data-lang', code);
    document.documentElement.setAttribute('lang', code === 'zh' ? 'zh-CN' : code);
    return current;
  }

  function lang() { return current; }

  /* 把 data-i18n 等标记应用到 DOM */
  function apply(root) {
    var scope = root || document;
    scope.querySelectorAll('[data-i18n]').forEach(function (el) {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    scope.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
    });
    scope.querySelectorAll('[data-i18n-title]').forEach(function (el) {
      el.setAttribute('title', t(el.getAttribute('data-i18n-title')));
    });
    scope.querySelectorAll('[data-i18n-aria]').forEach(function (el) {
      el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria')));
    });
    document.title = t('app.name') + ' · ' + t('brand.tagline');
  }

  global.I18N = {
    dict: DICT,
    langs: LANGS,
    t: t,
    setLang: setLang,
    lang: lang,
    apply: apply,
    has: function (key) { return Object.prototype.hasOwnProperty.call(DICT[current] || {}, key); },
    missingKeys: function () {
      var base = Object.keys(DICT.zh || {});
      var out = {};
      LANGS.forEach(function (l) {
        var table = DICT[l.code] || {};
        var miss = base.filter(function (k) { return table[k] === undefined; });
        if (miss.length) out[l.code] = miss;
      });
      return out;
    }
  };
})(window);
