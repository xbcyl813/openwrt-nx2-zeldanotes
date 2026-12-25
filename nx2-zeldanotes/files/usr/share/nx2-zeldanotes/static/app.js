'use strict';
const $ = s => document.querySelector(s);
let LANG = localStorage.getItem('zn_lang') || ((navigator.language || '').toLowerCase().startsWith('zh') ? 'zh' : 'en');

const STR = {
  en: {
    subtitle: 'The Legend of Zelda: Ocarina of Time', titles: 'Titles', back: 'Back',
    info_desc: 'A local, unofficial Zelda Notes companion for The Legend of Zelda: Ocarina of Time. Live map, save bits, collectible atlas, ocarina and quiz in the style of the official app.',
    info_hint: 'Tap an icon in the phone, or pick a page from the list on the left.',
    tile_map: 'Map', tile_gossip: 'Gossip Quests', tile_hall: 'Hall of Fallen Foes', tile_today: "Today's Record",
    tile_playdata: 'My Play Data', tile_global: 'Global Play Data', tile_photo: 'Photo Studio', tile_threads: 'Threads of Time',
    tile_amiibo: 'amiibo', tile_ocarina: 'Play Ocarina', tile_quiz: 'Ocarina of Time Quiz', tile_settings: 'App Settings',
    connecting: 'Connecting…', online: 'Online', offline: 'Offline', online_sec: 'Online · {n}s', online_pos: 'Online · position {n}s ago',
    wait_game: 'Waiting for game…', wait_map: 'Game connected · waiting for position…',
    home_foot: 'Local service · {l} logins · {d} docs · {u} uploads · {r} play reports', home_wait: 'Local Zelda Notes · waiting for data…',
    more: 'More', area_completion: 'Area Completion {n}%', switch_era: "Switch map to Link's current era >", recenter: 'Recenter',
    filter_trail: 'Trail', map_wait: 'Waiting for game position…', era_filter: 'Showing: {e}',
    map_world: 'World map', world_regions: 'regions unlocked', world_hint: 'Visited areas and areas with collectibles lift the fog.', world_here: 'You are here',
    world_open: 'Open Collectible Atlas', world_locked_n: '{n} regions still in fog', world_selected: 'Selected region', world_unlocked_list: 'Unlocked areas',
    map_live: 'Live map', map_atlas: 'Collectible Atlas', atlas_loading: 'Loading atlas…', atlas_tracked: 'Tracked {n} / 184',
    atlas_all: 'All', atlas_only: 'Uncollected only', atlas_place: 'Area', atlas_age_any: 'Any age', atlas_items_n: '{n} items', atlas_mark: 'Mark collected',
    atlas_marked: 'Collected ✓', atlas_requirements: 'Requirements', atlas_night: 'Night only', atlas_tap: 'Tap a pin on the map to see details',
    atlas_source: 'Collectible names, coordinates and descriptions: Ocarina Atlas (AGPL-3.0), for the local atlas only.',
    overall_completion: 'Overall completion', area_completion_list: 'Area completion', region_completion: 'Region completion', close: 'Close', filters: 'Filters',
    area_sheet_note: 'Area percentages are calculated from collectibles tracked in the local atlas.',
    gossip_tab_cards: 'Rumours', gossip_tab_all: 'All 100', rumor_n: 'Rumor {n}', points_n: '+{n}P',
    found_btn: 'Found!', found_done: 'Found ✓', prev: '‹ Prev', next: 'Next ›',
    gossip_card_note: 'Find the place in game, then tap Found! (saved locally)', gossip_found_n: '{n}/100 found',
    hall_back: '‹ Back to list', foe_n: 'Foe #{n}', hall_about: 'About this foe', best_time: 'Best time', tab_records: 'Records', tab_rankings: 'Rankings',
    defeated_tag: 'Defeated', not_defeated_tag: 'Not defeated yet', no_medal: 'No medal',
    no_time: 'No record yet', keep_at_it: 'Keep at it…', ranking_empty: 'No rankings yet (uploaded after a Hall rematch)',
    enemy_pick: 'Tap a foe cell to open its records and rankings', earned: 'Earned', not_earned: 'Locked',
    cur_scene: 'Current area', completion: 'Completion Progress', child: 'Child', adult: 'Adult', indoor: 'Indoor', outdoor: 'Outdoor',
    facing: 'Facing', session: 'session', zone_label: 'Zone', trail_note: 'The trail canvas shows the current area; it follows the game every second.',
    areas: 'Areas', visited_n: '{n} visited', visits: '{n} visits · last {t}', none: 'None', recent_changes: 'Recent area changes',
    trail_pts: '{n} pts · trail {d} m', wait_more: 'Waiting for more positions…', no_pos: 'No position yet (appears in game)',
    tab_quests: 'Quests', tab_rewards: 'Rewards', gossip_title: 'Gossip Quests', completed_n: '{n}/100 Completed',
    gossip_note: 'The local build shows the first 100 bits of the episode bitset as 100 quest cells; discovered rumours show here.',
    no_flags: ' (no save flags received yet)', knowledge_bits: 'Knowledge bits: {v}',
    gossip_points: 'Gossip Points {n} P', unlocked: 'Unlocked', price: '300 P',
    hall_title: 'Hall of Fallen Foes', defeated_n: '{n} types defeated',
    hall_note: 'Cells come from the defeated-enemy bitset. Scores appear here after the game sends RegisterScore.',
    scores_title: 'Scores', no_scores: 'No scores yet (uploaded after a Hall battle)',
    thresholds: 'Medal thresholds: Bronze 01:00 · Silver 00:45 · Gold 00:30 · Master 00:15 (varies by foe)',
    tab_timeline: 'Timeline', tab_data: 'Data', today_note: 'Record (from {d} 05:00; a day starts at 05:00)',
    no_events_today: 'No events today', data_counts: 'Data · save bitset counts', no_flags_yet: 'No save flags received yet',
    data_changes: "Today's changes (bitset count deltas)", none2: 'None',
    md_citizen: 'Citizen of Hyrule', md_monsters: "Monsters' Bane", md_skull: 'Skulltula Hunter', md_heart: 'Heart Collector',
    md_treasure: 'Treasure Hunter', md_dist: 'Distance Trekker',
    unit_completion: 'Completion %', unit_enemies: 'enemy types defeated', unit_skull: 'Gold Skulltulas', unit_heart: 'Heart Pieces',
    unit_chest: 'Treasure Chests', unit_dist: 'distance walked (m)', bronze: 'Bronze', silver: 'Silver', gold: 'Gold', master: 'Master', locked: 'Locked',
    rupees: 'Rupees Banked', rupees_note: 'Rupees Banked is filled by the Zelda Notes Co. transfer document; not received yet in the local build.',
    profile_line: 'Local profile · {n} logins', player: 'Link',
    playtime: 'Play time', sessions: 'Sessions', collection_title: 'Collection progress',
    duration_hm: '{h}h {m}m', duration_m: '{m}m', collected_of: '{s} / {t}',
    global_title: 'Global Play Data', global_note: 'The official app shows all players. This local build has no Nintendo servers, so it shows your own data.',
    g_enemies: 'Enemy types defeated', g_skull: 'Gold Skulltulas', g_heart: 'Heart Pieces', g_chest: 'Treasure Chests', g_dist: 'Distance walked',
    known_for: 'You are known for…', local_stats: 'Local statistics (no global comparison)',
    photo_title: 'Photo Studio', photos_n: '{n} photos',
    photo_note: 'Pictures uploaded from the phone are stored in local data/photos/. The official “screenshot import” needs native access; the local build uses your phone album instead.',
    add_photos: '＋ Add pictures from phone', game_uploads: 'Game uploads', photo_label: 'photo',
    threads_title: 'Threads of Time', threads_note: 'Chapters light up from the stages you have visited (official version reveals a tapestry as the story advances).',
    visited: 'Visited', not_visited: 'Not visited', visited_stages: 'Visited stages ({n})',
    ch_kokiri: 'Kokiri Forest', ch_deku: 'Great Deku Tree', ch_market: 'Hyrule Market', ch_dodongo: "Dodongo's Cavern", ch_jabu: "Jabu-Jabu's Belly",
    ch_time: 'Temple of Time', ch_forest: 'Forest Temple', ch_fire: 'Fire Temple', ch_water: 'Water Temple', ch_shadow: 'Shadow Temple',
    ch_spirit: 'Spirit Temple', ch_ganon: "Ganon's Castle",
    ch_kakariko: 'Kakariko Village', ch_graveyard: 'Graveyard', ch_goron: 'Goron City / Death Mountain', ch_zora: 'Zora River / Domain',
    ch_lake: 'Lake Hylia', ch_gerudo: 'Gerudo Valley / Fortress', ch_lost: 'Lost Woods', ch_well: 'Bottom of the Well', ch_ice: 'Ice Cavern',
    amiibo_note: 'amiibo needs the console NFC reader and a physical amiibo; the local build cannot provide that. The official app’s 35 amiibo registry and daily rules live in Nintendo’s cloud.',
    amiibo_note2: 'The in-game “virtual amiibo” configuration is supplied by the server (appconfig virtualAmiiboNumberingIdList: 30 numbers).',
    tab_play: 'Play', tab_scores: 'Game Scores', ocarina_title: 'Play Ocarina', guided: 'Guided: {n}', free_play: 'Free play',
    oc_hint: 'Tap the notes below to play. Pick a song in Game Scores for Guided Play.',
    target: 'Target: {seq}', hint_done: '✓ Song complete: {n}', hint_progress: 'Progress {p} / {n}', hint_again: 'Try again',
    scores_collected: 'Scores collected: {n}', guided_btn: 'Guided Play',
    song_lullaby: "Zelda's Lullaby", song_epona: "Epona's Song", song_saria: "Saria's Song", song_sun: "Sun's Song", song_time: 'Song of Time',
    song_storms: 'Song of Storms', song_soaring: 'Song of Soaring', song_forest: 'Minuet of Forest', song_fire: 'Bolero of Fire', song_water: 'Serenade of Water',
    song_shadow: 'Nocturne of Shadow', song_spirit: 'Requiem of Spirit', song_light: 'Prelude of Light',
    quiz_title: 'Ocarina of Time Quiz', quiz_note: 'Pick a level. 15 seconds per question; your streak is saved locally. Best streak: {n}',
    lv_egg: 'Egg Level', lv_cucco: 'Cucco Level', lv_cojiro: 'Cojiro Challenge', start: 'Start', best_streak: 'Best streak {n}',
    prepare: 'Get ready…', question_n: 'Question {i} / {n}', streak_n: 'Streak {n}', correct: '✓ Correct', wrong: '✗ Wrong', result: 'Result',
    result_line: 'Streak {n} · Best {b}', again: 'Play again',
    settings_title: 'App Settings', settings_note: 'Settings for this local Zelda Notes page. Saved in this browser.',
    language: 'Language', lang_zh: '中文', lang_en: 'English', lang_note: 'All labels and built-in text switch to the chosen language.',
    about: 'About', about_text: 'Local Zelda Notes for The Legend of Zelda: Ocarina of Time (Switch 2, 1.1.1). Unofficial fan project; no Nintendo assets are included.',
    tile_history: 'History', history_title: 'Play History', history_note: 'Past days and what your save gained (a day runs 05:00–04:59).',
    history_empty: 'No history yet', history_events: '{n} events', history_gains: 'Gains', export_data: 'Export data (JSON)',
    banner_note: 'Offline 90DNS: strict · UI language: {l}',
    month_day: '{m}/{d}',
  },
  zh: {
    subtitle: '塞尔达传说：时之笛', titles: '标题一览', back: '返回',
    info_desc: '本地非官方的《塞尔达传说：时之笛》ZELDA NOTES 伴随页：实时地图、存档位图、收集图鉴、陶笛与检定，按官方界面风格重新排版。',
    info_hint: '点击手机里的图标，或用左侧列表切换页面。',
    tile_map: '地图', tile_gossip: '传闻任务', tile_hall: '万魔殿', tile_today: '今日记录',
    tile_playdata: '个人档案', tile_global: '大家的游玩数据', tile_photo: '相册工作室', tile_threads: '时之轨迹+',
    tile_amiibo: 'amiibo使用', tile_ocarina: '吹奏笛子', tile_quiz: '时之笛检定', tile_settings: '应用配置',
    connecting: '连接中…', online: '在线', offline: '未连接', online_sec: '在线 · {n}秒', online_pos: '在线 · {n}秒前',
    wait_game: '等待游戏…', wait_map: '已连接 · 等待位置…',
    home_foot: '本地服务 · 已登录 {l} 次 · 文档 {d} · 上传 {u} · 游玩报告 {r}', home_wait: '本地 Zelda Notes · 等待数据…',
    more: '更多', area_completion: '区域完成度 {n}%', switch_era: '切换到林克当前的年代 >', recenter: '回到当前位置',
    filter_trail: '轨迹', map_wait: '等待游戏位置…', era_filter: '显示：{e}',
    map_world: '全景地图', world_regions: '个区域已解锁', world_hint: '到访过的区域，或已经找到收集品的区域，会驱散迷雾。', world_here: '当前位置',
    world_open: '打开收集图鉴', world_locked_n: '还有 {n} 个区域在迷雾中', world_selected: '当前区域', world_unlocked_list: '已解锁区域',
    map_live: '实时地图', map_atlas: '收集图鉴', atlas_loading: '图鉴加载中…', atlas_tracked: '已追踪 {n} / 184',
    atlas_all: '全部', atlas_only: '只看未收集', atlas_place: '区域', atlas_age_any: '不限年龄', atlas_items_n: '{n} 个收集品', atlas_mark: '标记已收集',
    atlas_marked: '已收集 ✓', atlas_requirements: '所需道具', atlas_night: '仅夜间', atlas_tap: '点一下图上的标记查看详情',
    atlas_source: '收集品名称、坐标与说明来自 Ocarina Atlas（AGPL-3.0），仅用于本地图鉴。',
    overall_completion: '整体达成率', area_completion_list: '各个区域的达成率', region_completion: '区域达成率', close: '关闭', filters: '筛选',
    area_sheet_note: '区域百分比按本地图鉴中已标记的收集品计算。',
    gossip_tab_cards: '传闻', gossip_tab_all: '全部 100', rumor_n: '传闻 {n}', points_n: '+{n}P',
    found_btn: '找到了！', found_done: '已发现 ✓', prev: '‹ 上一则', next: '下一则 ›',
    gossip_card_note: '在游戏里找到该地点后点“找到了！”（本地记录）', gossip_found_n: '已发现 {n}/100',
    hall_back: '‹ 返回列表', foe_n: '强敌 #{n}', hall_about: '怪物资料', best_time: '最佳时间', tab_records: '纪录', tab_rankings: '排名',
    defeated_tag: '已击败', not_defeated_tag: '尚未击败', no_medal: '暂无奖牌',
    no_time: '尚无成绩', keep_at_it: '继续努力…', ranking_empty: '暂无排名（在强敌厅重战后上传）',
    enemy_pick: '点一下敌人格子，查看它的纪录与排名', earned: '已获得', not_earned: '未获得',
    cur_scene: '当前场景', completion: '完成进度', child: '童年', adult: '成年', indoor: '室内', outdoor: '室外',
    facing: '朝向', session: '会话', zone_label: '区域', trail_note: '轨迹画布只画当前场景；地图跟随游戏每秒更新。',
    areas: '区域', visited_n: '已到访 {n}', visits: '到访 {n} 次 · 最近 {t}', none: '暂无', recent_changes: '最近场景变化',
    trail_pts: '{n} 点 · 轨迹 {d} m', wait_more: '等待更多位置…', no_pos: '暂无位置（进入游戏后出现）',
    tab_quests: '任务', tab_rewards: '奖励', gossip_title: '传闻任务', completed_n: '{n}/100 已完成',
    gossip_note: '本地版把游戏传来的传闻位图按 100 格展示；发现传闻后可在此查看。',
    no_flags: '（还没有收到存档标志）', knowledge_bits: '知识位图：{v}',
    gossip_points: '八卦点数 {n} P', unlocked: '已解锁', price: '300 P',
    hall_title: '万魔殿', defeated_n: '已击败 {n} 种',
    hall_note: '方格来自“击败敌人”位图。成绩由游戏上传后出现在下面。',
    scores_title: '成绩', no_scores: '暂无成绩（在游戏里完成对手馆战斗后上传）',
    thresholds: '奖牌门槛：铜牌 01:00 · 银牌 00:45 · 金牌 00:30 · 大师 00:15（随敌人不同）',
    tab_timeline: '时间线', tab_data: '数据', today_note: '记录（{d} 05:00 起，05:00 为一天边界）',
    no_events_today: '今天还没有事件', data_counts: '数据 · 存档位图计数', no_flags_yet: '还没有收到存档标志',
    data_changes: '今日变化（位图计数差值）', none2: '暂无',
    md_citizen: '海拉鲁公民', md_monsters: '怪物克星', md_skull: '骷髅蜘蛛猎手', md_heart: '心之碎片收藏家',
    md_treasure: '宝箱猎人', md_dist: '远行者',
    unit_completion: '完成度 %', unit_enemies: '击败敌人种类', unit_skull: '金色骷髅蜘蛛', unit_heart: '心之碎片',
    unit_chest: '宝箱', unit_dist: '行走距离（m）', bronze: '铜牌', silver: '银牌', gold: '金牌', master: '大师', locked: '未解锁',
    rupees: '存入的卢比', rupees_note: '“存入的卢比”来自游戏内 Zelda Notes 公司的转账文档；本地版暂未收到。',
    profile_line: '本地档案 · 登录 {n} 次', player: '林克',
    playtime: '游玩时间', sessions: '游玩会话', collection_title: '收集进度',
    duration_hm: '{h} 小时 {m} 分', duration_m: '{m} 分钟', collected_of: '{s} / {t}',
    global_title: '大家的游玩数据', global_note: '官方版显示所有玩家的统计；本地版没有任天堂服务器，这里显示你自己的本地数据。',
    g_enemies: '击败敌人种类', g_skull: '金色骷髅蜘蛛', g_heart: '心之碎片', g_chest: '宝箱', g_dist: '行走距离',
    known_for: '你的特点是…', local_stats: '本地统计（无全球对比）',
    photo_title: '相册工作室', photos_n: '{n} 张',
    photo_note: '手机上传的图片保存在本地服务 data/photos/ 中。官方版的“游戏截图导入”需要主机原生能力，本地版用手机相册代替。',
    add_photos: '＋ 从手机添加图片', game_uploads: '游戏上传', photo_label: '照片',
    threads_title: '时之轨迹+', threads_note: '挂毯按到访过的关卡点亮（官方版是随剧情推进逐渐显露的挂毯画）。',
    visited: '已到访', not_visited: '未到访', visited_stages: '已到访关卡（{n}）',
    ch_kokiri: '科基里森林', ch_deku: '德库树', ch_market: '海拉鲁集市', ch_dodongo: '多冬哥洞窟', ch_jabu: '贾布贾布腹中',
    ch_time: '时之神殿', ch_forest: '森林神殿', ch_fire: '火之神殿', ch_water: '水之神殿', ch_shadow: '暗影神殿',
    ch_spirit: '魂之神殿', ch_ganon: '盖侬城堡',
    ch_kakariko: '卡卡利科村', ch_graveyard: '墓地', ch_goron: '哥隆城 / 死亡之山', ch_zora: '卓拉河 / 卓拉领域',
    ch_lake: '海利亚湖', ch_gerudo: '格鲁德峡谷 / 要塞', ch_lost: '迷途森林', ch_well: '井底', ch_ice: '冰之洞窟',
    amiibo_note: 'amiibo 需要主机的 NFC 读卡器和实体 amiibo，本地版无法提供。官方版的 35 个 amiibo 登记、每日规则等属于任天堂云端功能。',
    amiibo_note2: '游戏侧的“虚拟 amiibo”配置已由服务器给出（应用配置：30 个虚拟 amiibo 编号）。',
    tab_play: '演奏', tab_scores: '游戏曲谱', ocarina_title: '吹奏笛子', guided: '引导：{n}', free_play: '自由演奏',
    oc_hint: '点下面的音符发声；到“游戏曲谱”选一首歌可进入引导演奏。',
    target: '目标：{seq}', hint_done: '✓ 演奏完成：{n}', hint_progress: '进度 {p} / {n}', hint_again: '重来一次',
    scores_collected: '已收集曲谱：{n}', guided_btn: '引导演奏',
    song_lullaby: '塞尔达摇篮曲', song_epona: '艾波娜之歌', song_saria: '萨莉亚之歌', song_sun: '太阳之歌', song_time: '时之歌',
    song_storms: '风暴之歌', song_soaring: '飞翔之歌', song_forest: '森林小步舞曲', song_fire: '火之波莱罗', song_water: '水之小夜曲',
    song_shadow: '暗影夜曲', song_spirit: '魂之安魂曲', song_light: '光之前奏曲',
    quiz_title: '时之笛检定', quiz_note: '选一个等级开始。每题 15 秒；连对计数会写入本地最高纪录。最高连对：{n}',
    lv_egg: '蛋级', lv_cucco: '咕咕鸡级', lv_cojiro: '科吉罗挑战', start: '开始', best_streak: '最高连对 {n}',
    prepare: '准备…', question_n: '第 {i} / {n} 题', streak_n: '连对 {n}', correct: '✓ 正确', wrong: '✗ 错误', result: '结果',
    result_line: '连对 {n} · 最高 {b}', again: '再来一局',
    settings_title: '应用配置', settings_note: '本地 Zelda Notes 页面的设置，保存在本浏览器中。',
    language: '语言', lang_zh: '中文', lang_en: 'English', lang_note: '所有标签与内置文字都会切换成所选语言。',
    about: '关于', about_text: '《塞尔达传说：时之笛》（Switch 2，1.1.1）的本地 Zelda Notes。非官方同人项目，不包含任天堂资源。',
    tile_history: '游玩历史', history_title: '游玩历史', history_note: '过去的日子与你存档的收获（一天为 05:00–04:59）。',
    history_empty: '暂无历史', history_events: '{n} 条事件', history_gains: '收获', export_data: '导出数据（JSON）',
    banner_note: '离线 90DNS：严格模式 · 界面语言：{l}',
    month_day: '{m}/{d}',
  },
};
function t(k) { const d = STR[LANG] || STR.en; return d[k] != null ? d[k] : (STR.en[k] != null ? STR.en[k] : k); }
function tf(k, p) { let s = t(k); for (const a in (p || {})) s = s.split('{' + a + '}').join(p[a]); return s; }

let S = null, route = 'home', lastGood = 0, ui = {}, quiz = null, ocarina = {guided: null, progress: 0};
let quizTimer = null, quizNext = null;

const TILES = [['map', 'tile_map'], ['gossip', 'tile_gossip'], ['hall', 'tile_hall'], ['today', 'tile_today'],
  ['playdata', 'tile_playdata'], ['global', 'tile_global'], ['photo', 'tile_photo'], ['threads', 'tile_threads'],
  ['amiibo', 'tile_amiibo'], ['ocarina', 'tile_ocarina'], ['quiz', 'tile_quiz']];
const EXTRA_TILES = [['history', 'tile_history'], ['settings', 'tile_settings']];

const ICON_OPEN = '<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">';
const ICONS = {
  map: ICON_OPEN + '<rect x="8" y="10" width="48" height="44" rx="4" fill="#f0dcae" stroke="#8a6a35" stroke-width="2"/><path d="M12 44 C20 34 26 42 32 34 C38 26 46 34 52 24" fill="none" stroke="#6d8a4e" stroke-width="3" stroke-linecap="round"/><path d="M32 20 L25 44 L32 39 L39 44 Z" fill="#c94a2a" stroke="#7d2c18" stroke-width="1.2"/><path d="M14 18 h10 M14 22 h6" stroke="#9a7a45" stroke-width="2" stroke-linecap="round"/></svg>',
  gossip: ICON_OPEN + '<circle cx="27" cy="27" r="13" fill="#bfe6ff" stroke="#c9a050" stroke-width="5"/><path d="M37 37 L52 52" stroke="#8a5a2a" stroke-width="7" stroke-linecap="round"/><path d="M21 27 a8 8 0 0 1 8 -8" stroke="#fff" stroke-width="2" fill="none" opacity=".7"/></svg>',
  hall: ICON_OPEN + '<path d="M12 26 C12 16 20 10 32 10 C44 10 52 16 52 26 L52 40 C52 50 44 56 32 56 C20 56 12 50 12 40Z" fill="#7a4a2a" stroke="#3a2414" stroke-width="2"/><path d="M12 24 C6 18 6 10 14 8 C16 14 18 18 22 20Z M52 24 C58 18 58 10 50 8 C48 14 46 18 42 20Z" fill="#c9a050"/><circle cx="24" cy="30" r="5" fill="#ffd76a"/><circle cx="40" cy="30" r="5" fill="#ffd76a"/><circle cx="24" cy="30" r="2" fill="#2a1a0c"/><circle cx="40" cy="30" r="2" fill="#2a1a0c"/><path d="M24 44 Q32 50 40 44" stroke="#2a1a0c" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M26 44 l2 5 M38 44 l-2 5" stroke="#fff" stroke-width="2"/></svg>',
  today: ICON_OPEN + '<rect x="16" y="10" width="32" height="44" rx="3" fill="#efe0b8" stroke="#8a6a35" stroke-width="2"/><rect x="12" y="8" width="40" height="6" rx="3" fill="#c9a050"/><rect x="12" y="50" width="40" height="6" rx="3" fill="#c9a050"/><path d="M22 22h20 M22 29h20 M22 36h14" stroke="#7a5a30" stroke-width="2" stroke-linecap="round"/><circle cx="42" cy="42" r="5" fill="#b83a2a"/></svg>',
  playdata: ICON_OPEN + '<circle cx="32" cy="32" r="24" fill="#1f3a25" stroke="#c9a050" stroke-width="3"/><circle cx="32" cy="30" r="11" fill="#e8c9a0"/><path d="M18 30 C18 16 28 10 36 12 C44 14 48 20 46 30 C40 24 26 24 18 30Z" fill="#3f7d3a"/><path d="M18 54 C20 44 26 40 32 40 C38 40 44 44 46 54Z" fill="#3f7d3a"/><circle cx="27" cy="30" r="1.6" fill="#2a1a0c"/><circle cx="37" cy="30" r="1.6" fill="#2a1a0c"/></svg>',
  global: ICON_OPEN + '<rect x="10" y="46" width="10" height="10" rx="1" fill="#e0a040"/><rect x="23" y="36" width="10" height="20" rx="1" fill="#e0a040"/><rect x="36" y="26" width="10" height="30" rx="1" fill="#e0a040"/><rect x="49" y="18" width="10" height="38" rx="1" fill="#e0a040"/><path d="M8 56h52" stroke="#8a5a2a" stroke-width="3" stroke-linecap="round"/></svg>',
  photo: ICON_OPEN + '<rect x="8" y="12" width="48" height="40" rx="3" fill="#f1e2c4" stroke="#8a5a2a" stroke-width="3"/><rect x="14" y="18" width="36" height="24" fill="#8fbfd9"/><path d="M22 32 q4 -4 8 0 q4 -4 8 0" stroke="#2a2a2a" stroke-width="2" fill="none"/><circle cx="42" cy="24" r="3" fill="#fff2a0"/><path d="M10 58 h44" stroke="#c9a050" stroke-width="3" stroke-linecap="round"/></svg>',
  threads: ICON_OPEN + '<path d="M10 12 h44 M10 18 h44" stroke="#c9a050" stroke-width="3" stroke-linecap="round"/><rect x="14" y="20" width="36" height="32" fill="#8a2a1a" stroke="#c9a050" stroke-width="3"/><path d="M22 24 v24 M32 22 v28 M42 24 v24" stroke="#c9a050" stroke-width="1.4" opacity=".7"/><path d="M18 52 v6 M26 52 v6 M34 52 v6 M42 52 v6 M50 52 v6" stroke="#c9a050" stroke-width="2"/><circle cx="32" cy="34" r="6" fill="#e8c060" opacity=".85"/></svg>',
  amiibo: ICON_OPEN + '<rect x="12" y="14" width="40" height="36" rx="6" fill="#1e2a36" stroke="#c9a050" stroke-width="2"/><circle cx="25" cy="32" r="7" fill="#e05a3a"/><path d="M34 26 h14 M34 32 h12 M34 38 h14" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>',
  ocarina: ICON_OPEN + '<path d="M8 34 C10 22 24 16 38 18 C50 20 56 26 56 32 C56 40 48 46 36 48 C22 50 8 44 8 34Z" fill="#4a7fb5" stroke="#1f3550" stroke-width="2"/><path d="M12 34 C16 27 26 22 38 23" stroke="#8fc0e8" stroke-width="3" fill="none" opacity=".7"/><circle cx="24" cy="31" r="3" fill="#0f1c2a"/><circle cx="34" cy="28" r="3" fill="#0f1c2a"/><circle cx="44" cy="29" r="3" fill="#0f1c2a"/><circle cx="25" cy="40" r="3" fill="#0f1c2a"/><circle cx="35" cy="37" r="3" fill="#0f1c2a"/><circle cx="45" cy="38" r="3" fill="#0f1c2a"/></svg>',
  quiz: ICON_OPEN + '<path d="M8 26 32 16l24 10-24 10Z" fill="#2f6b45" stroke="#c9a050" stroke-width="2"/><path d="M20 31 v10 c8 5 16 5 24 0V31" fill="#3f7d55"/><path d="M52 28 v14" stroke="#e0b040" stroke-width="3"/><circle cx="52" cy="43" r="3" fill="#e0b040"/></svg>',
  history: ICON_OPEN + '<circle cx="32" cy="32" r="22" fill="#2a2016" stroke="#c9a050" stroke-width="3"/><path d="M14 18 v10 h10" stroke="#c9a050" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M32 18 v14 l10 6" stroke="#f1e4c6" stroke-width="3" fill="none" stroke-linecap="round"/></svg>',
  settings: ICON_OPEN + '<circle cx="32" cy="32" r="8" fill="#2a2016" stroke="#c9a050" stroke-width="3"/><path d="M32 8v8M32 48v8M8 32h8M48 32h8M15 15l6 6M43 43l6 6M49 15l-6 6M21 43l-6 6" stroke="#c9a050" stroke-width="3.5" stroke-linecap="round"/></svg>',
};

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LOC = LANG === 'zh' ? 'zh-CN' : 'en-US';
const fmtT = ts => { try { return new Date(ts * 1000).toLocaleTimeString(LOC, {hour12: false}); } catch (e) { return ''; } };
const fmtD = ts => { try { const d = new Date(ts * 1000); return tf('month_day', {m: d.getMonth() + 1, d: d.getDate()}); } catch (e) { return ''; } };
const f2 = v => (typeof v === 'number' ? v.toFixed(2) : (v == null ? '—' : v));
const clamp01 = x => Math.max(0, Math.min(1, x));
const flagObj = k => (S && S.flags && S.flags[k]) || null;
const flagSet = k => {
  const o = flagObj(k);
  if (!o) return 0;
  // The gold_skulltula field is 128 bits, but only bits 0..99 are the 100 token slots.
  if (k === 'gold_skulltula' && typeof o.hex === 'string') return bitsOfHex(o.hex).slice(0, 100).reduce((a, b) => a + b, 0);
  return typeof o.set === 'number' ? o.set : 0;
};

function bitsOfHex(hex) {
  const out = [];
  if (!hex) return out;
  for (let i = 0; i < hex.length; i += 2) {
    const b = parseInt(hex.slice(i, i + 2), 16);
    for (let k = 0; k < 8; k++) out.push((b >> k) & 1);
  }
  return out;
}
function completionPct() {
  const g = [['gold_skulltula', 100], ['heart_pieces', 36], ['treasure_box', 184], ['defeated_enemy', 128]];
  let sum = 0, n = 0;
  for (const [k, tot] of g) if (flagObj(k)) { sum += clamp01(flagSet(k) / tot); n++; }
  return n ? Math.round(sum / n * 100) : 0;
}
function trailDistance() {
  let s = 0; const tr = (S && S.trail) || [];
  for (let i = 1; i < tr.length; i++) {
    if (!tr[i].stage || tr[i].stage !== tr[i - 1].stage) continue;
    const dx = tr[i].x - tr[i - 1].x, dz = tr[i].z - tr[i - 1].z;
    s += Math.sqrt(dx * dx + dz * dz);
  }
  return s;
}
function dayStart(now) {
  const d = new Date((now || (S && S.now) || Date.now() / 1000) * 1000);
  if (d.getHours() < 5) d.setDate(d.getDate() - 1);
  d.setHours(5, 0, 0, 0);
  return d.getTime() / 1000;
}
function tierName(v, tiers) { let r = t('locked'); for (const [th, nm] of tiers) if (v >= th) r = nm; return r; }
const STAGE_ZH = {
  KokiriForest: '科基里森林', DekuTree: '德库树', HyruleField: '海拉鲁平原', HyruleMarket: '海拉鲁集市',
  HyruleCastle: '海拉鲁城堡', TimeTemple: '时之神殿', TempleOfTime: '时之神殿', Graveyard: '墓地',
  DeathMountainTrail: '死亡之山山道', DeathMountain: '死亡之山', GoronCity: '哥隆城', ZoraRiver: '卓拉河',
  ZoraDomain: '卓拉领域', LakeHylia: '海利亚湖', GerudoValley: '格鲁德谷', GerudoFortress: '格鲁德要塞',
  DesertColossus: '沙漠巨像', LostWoods: '迷失森林', Kakariko: '卡卡利科村', LonLonRanch: '隆隆牧场',
  BottomOfTheWell: '井底', IceCavern: '冰之洞窟', Dodongo: '多冬哥洞窟', JabuJabu: '贾布贾布腹中',
  ForestTemple: '森林神殿', FireTemple: '火之神殿', WaterTemple: '水之神殿', ShadowTemple: '暗影神殿',
  SpiritTemple: '魂之神殿', InsideGanonCastle: '盖侬城堡内部', GanonCastle: '盖侬城堡',
  DodongosCavern: '多冬哥洞窟', InsideDekuTree: '德库树内部', GerudoTrainingGround: '格鲁德训练场',
  DrainWell: '井底', BombchuBowling: '炸弹鼠保龄球', Market: '集市', Castle: '城堡',
};
function stageName(id) {
  if (!id) return '—';
  if (LANG !== 'zh') return id;
  let core = id, suffix = '';
  for (const suf of ['_Child', '_Adult']) if (core.endsWith(suf)) { suffix = suf === '_Child' ? '（童年）' : '（成年）'; core = core.slice(0, -suf.length); break; }
  return (STAGE_ZH[core] || core) + suffix;
}
function fmtDuration(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  return h > 0 ? tf('duration_hm', {h, m}) : tf('duration_m', {m});
}
const GROUP_ZH = {location: '地点', knowledge: '知识', soft_soil: '软土', business_scrub: '商贩', hidden_grotto: '隐藏洞窟',
  floor: '楼层', room: '房间', treasure_box: '宝箱', defeated_enemy: '击败敌人', gold_skulltula: '金色骷髅蜘蛛',
  heart_pieces: '心之碎片', icon: '图标', state: '状态', ocarina_score: '曲谱', scarecrow: '稻草人', episode: '事件',
  timestamp: '时间', game_session_id: '游戏会话', porter_session_id: '同步会话', game_id: '游戏', rupee: '卢比'};
function groupName(k) { return LANG === 'zh' ? (GROUP_ZH[k] || k) : k; }
function fmtDay(ts) { try { return new Date((ts || 0) * 1000).toLocaleDateString(LOC, {month: 'short', day: 'numeric'}); } catch (e) { return ''; } }
function dayKey(ts) { const d = new Date(dayStart(ts) * 1000); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function fmtRace(sec) {
  if (sec == null) return '—';
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return String(m).padStart(2, '0') + ':' + (s < 10 ? '0' : '') + s.toFixed(2);
}
const KIND_ZH = {'map sync': '地图同步', login: '登录', 'save flags': '存档标志', app: '应用', rpc: 'RPC', upload: '上传',
  'play report': '游玩记录', leaderboard: '排行榜', document: '文档', 'game message': '游戏消息', photo: '照片', ready: '服务就绪'};
function eventKind(e) { return LANG === 'zh' ? (KIND_ZH[e.kind] || e.kind) : e.kind; }
function eventText(e) {
  const s = String(e.text == null ? '' : e.text);
  if (LANG !== 'zh') return s;
  if (e.kind === 'map sync') {
    let m = s.match(/^stage (\S*) zone (\S*), position (\[[^\]]*\])(, child)?/);
    if (m) return '场景 ' + stageName(m[1]) + ' · 区域 ' + (m[2] || '—') + ' · 位置 ' + m[3] + (m[4] ? ' · 童年' : '');
    m = s.match(/^started \(game session (\S+)\)/);
    if (m) return '已开始（游戏会话 ' + m[1] + '）';
  }
  if (e.kind === 'login') return s.replace(/^the game logged in as /, '游戏已登录：');
  if (e.kind === 'app' && /asking for map sync/.test(s)) return '请求地图同步';
  if (e.kind === 'save flags') { const m = s.match(/^(\d+) groups, set=(.*)$/); if (m) return m[1] + ' 组 · 已置位 ' + m[2]; }
  if (e.kind === 'leaderboard') return s.replace(/ by /, ' · 玩家 ');
  return s;
}
const maxTs = (arr) => arr && arr.length ? arr.reduce((a, x) => Math.max(a, x.ts || 0), 0) : 0;
function latestTs(id) {
  if (!S) return 0;
  const tr = S.trail || [];
  switch (id) {
    case 'map': return tr.length ? tr[tr.length - 1].t : 0;
    case 'today': case 'history': return maxTs((S.events || []).filter(e => e.kind !== 'map sync'));
    case 'playdata': case 'gossip': return maxTs(S.flags_history || []);
    case 'hall': return maxTs(S.scores || []);
    case 'photo': return maxTs(S.photos || []);
    default: return 0;
  }
}
function isNew(id) { const latest = latestTs(id); if (!latest) return false; return latest > (parseFloat(localStorage.getItem('zn_seen_' + id)) || 0); }
function markSeen(id) { if (S) localStorage.setItem('zn_seen_' + id, String(S.now)); }
function collectionGrid(key, total) {
  const o = flagObj(key); const bits = bitsOfHex(o ? o.hex : '').slice(0, total);
  while (bits.length < total) bits.push(0);
  return '<div class="bitgrid" style="margin-top:6px">' + bits.map((b, i) => '<div class="bit ' + (b ? 'on' : '') + '" title="' + (i + 1) + '"></div>').join('') + '</div>';
}

function drawTrail(c, tr, stage, opts) {
  opts = opts || {};
  if (!c) return;
  const w = c.clientWidth || 340, h = c.clientHeight || 200, dpr = Math.min(2, window.devicePixelRatio || 1);
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const light = !!c.closest('.parchment');
  if (light) {
    ctx.strokeStyle = 'rgba(120,90,50,.14)'; ctx.lineWidth = 1;
    for (let x = 20; x < w; x += 36) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 20; y < h; y += 36) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  }
  let pts = (tr || []).filter(p => p.stage && (!stage || p.stage === stage));
  if (opts.era) pts = pts.filter(p => (p.child ? 'child' : 'adult') === opts.era);
  pts = pts.slice(-400);
  if (!pts.length) { ctx.fillStyle = light ? '#6b5530' : '#8aa0b5'; ctx.font = '12px sans-serif'; ctx.fillText(t('no_pos'), 12, 24); return; }
  if (pts.length < 2 && !opts.follow) { ctx.fillStyle = light ? '#6b5530' : '#8aa0b5'; ctx.font = '12px sans-serif'; ctx.fillText(t('wait_more'), 12, 24); return; }
  let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
  for (const p of pts) { minx = Math.min(minx, p.x); maxx = Math.max(maxx, p.x); minz = Math.min(minz, p.z); maxz = Math.max(maxz, p.z); }
  const q = pts[pts.length - 1];
  let span, s, ox, oz;
  if (opts.follow) { span = 70; s = Math.min((w - 30) / span, (h - 34) / span); ox = w / 2 - q.x * s; oz = h / 2 + q.z * s; }
  else { span = Math.max(maxx - minx, maxz - minz, 1); s = Math.min((w - 30) / span, (h - 34) / span); ox = (w - span * s) / 2 - minx * s; oz = (h - span * s) / 2 + 8 + maxz * s; }
  const X = p => ox + p.x * s, Z = p => oz - p.z * s;
  if (opts.showTrail !== false && pts.length > 1) {
    ctx.strokeStyle = light ? 'rgba(64,98,54,.9)' : 'rgba(86,214,163,.9)'; ctx.lineWidth = 2; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(X(pts[0]), Z(pts[0]));
    for (let i = 1; i < pts.length; i++) ctx.lineTo(X(pts[i]), Z(pts[i]));
    ctx.stroke();
    ctx.fillStyle = light ? '#2f5b38' : '#56d6a3'; ctx.beginPath(); ctx.arc(X(pts[0]), Z(pts[0]), 3, 0, 7); ctx.fill();
  }
  ctx.save(); ctx.translate(X(q), Z(q)); ctx.rotate((opts.deg || 0) * Math.PI / 180);
  ctx.fillStyle = light ? '#a1441f' : '#f2c14e';
  ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(6.5, 8); ctx.lineTo(0, 4.5); ctx.lineTo(-6.5, 8); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = light ? '#6b5530' : '#8aa0b5'; ctx.font = '11px sans-serif';
  ctx.fillText(tf('trail_pts', {n: pts.length, d: trailDistance().toFixed(0)}), 8, 14);
}

/* ---------------------------------------------------------------- atlas dataset */
const CAT_ZH = {gs: '黄金骷髅蜘蛛', heart: '心之碎片', container: '心之容器', bean: '魔法豆', fairy: '大妖精', bottle: '空瓶', thought: '妖精思绪'};
const CAT_COLOR = {gs: '#e0a83c', heart: '#d9534f', container: '#b8322a', bean: '#5aa05a', fairy: '#d68ccb', bottle: '#4f8fd0', thought: '#9d7ad6'};
const PLACE_ZH = {kokiri: '科基里森林', perdido: '迷失森林', prado: '神圣森林草甸', llanura: '海拉鲁平原', lonlon: '隆隆牧场', ciudadela: '海拉鲁城下町',
  castillo: '海拉鲁城堡', kakariko: '卡卡利科村', cementerio: '墓地', sendero: '死亡之山山道', goron: '哥隆城', crater: '死亡之山火山口',
  rio: '卓拉河', dominio: '卓拉领域', fuente: '卓拉泉', lago: '海利亚湖', valle: '格鲁德谷', fortaleza: '格鲁德要塞', desierto: '幻影沙漠',
  coloso: '沙漠巨像', deku: '德库树内部', dodongos: '多冬哥洞窟', jabu: '贾布贾布腹中', bosque: '森林神殿', fuego: '火之神殿',
  agua: '水之神殿', sombra: '暗影神殿', espiritu: '魂之神殿', pozo: '井底', hielo: '冰之洞窟', gerudo: '格鲁德训练场', ganon: '盖侬城堡'};
const REQ_ZH = {bugs: '瓶装虫子', bombs: '炸弹', boomerang: '回旋镖', slingshot: '弹弓', bow: '弓', hookshot: '钩爪', longshot: '长钩爪',
  'megaton-hammer': '大锤', 'iron-boots': '铁靴', 'golden-scale': '金色鳞片', 'silver-gauntlets': '银色护手', 'lens-of-truth': '真实之镜',
  ocarina: '陶笛', 'sarias-song': '萨莉亚之歌', 'song-of-storms': '风暴之歌', epona: '艾波娜', 'planted-bean': '种下的魔法豆',
  bombchus: '炸弹鼠', 'fire-arrows': '火焰箭', 'hover-boots': '悬浮靴', 'silver-scale': '银色鳞片', 'goron-bracelet': '哥隆手环',
  'golden-gauntlets': '金色护手', 'mirror-shield': '镜盾', 'zora-tunic': '卓拉上衣', 'deku-sticks': '德库棒', 'dins-fire': '丁妮之火',
  'blue-fire': '蓝色火焰', 'zeldas-lullaby': '塞尔达摇篮曲', 'eponas-song': '艾波娜之歌', 'suns-song': '太阳之歌', 'song-of-time': '时之歌',
  'scarecrows-song': '稻草人之歌', 'bolero-of-fire': '火之波莱罗', 'gerudo-card': '格鲁德通行证'};
const STAGE_TO_PLACE = {KokiriForest: 'kokiri', DekuTree: 'deku', LostWoods: 'perdido', SacredForestMeadow: 'prado', HyruleField: 'llanura',
  LonLonRanch: 'lonlon', HyruleMarket: 'ciudadela', HyruleCastle: 'castillo', Kakariko: 'kakariko', Graveyard: 'cementerio',
  DeathMountainTrail: 'sendero', GoronCity: 'goron', DeathMountain: 'crater', ZoraRiver: 'rio', ZoraDomain: 'dominio', ZoraFountain: 'fuente',
  LakeHylia: 'lago', GerudoValley: 'valle', GerudoFortress: 'fortaleza', HauntedWasteland: 'desierto', DesertColossus: 'coloso',
  Dodongo: 'dodongos', JabuJabu: 'jabu', ForestTemple: 'bosque', FireTemple: 'fuego', WaterTemple: 'agua', ShadowTemple: 'sombra',
  SpiritTemple: 'espiritu', BottomOfTheWell: 'pozo', IceCavern: 'hielo', GerudoTrainingGround: 'gerudo', GanonCastle: 'ganon', InsideGanonCastle: 'ganon'};
let ATLAS = null, PROJ = null, GS_BITS = null, HEART_BITS = null, atlasLoading = false, atlasPins = [], mapViewState = null;
function catName(c) { return LANG === 'zh' ? (CAT_ZH[c] || c) : ((ATLAS && (ATLAS.categories.find(x => x.key === c) || {}).name) || c); }
function placeName(p) { return LANG === 'zh' ? (PLACE_ZH[p.id] || p.name) : p.name; }
function reqName(k) {
  if (LANG === 'zh') return REQ_ZH[k] || k;
  const r = ATLAS && ATLAS.requirements && ATLAS.requirements.find(x => x.key === k);
  return r ? r.name : k;
}
function atlasItemName(it) { return LANG === 'zh' && it.zh && it.zh.name ? it.zh.name : it.name; }
function atlasItemDesc(it) { return LANG === 'zh' && it.zh && it.zh.desc ? it.zh.desc : (it.desc || ''); }
function atlasMapLabel(m) {
  const L = m.label || m.id;
  if (LANG !== 'zh') return L;
  if (L === 'Main') return '主地图';
  if (L === 'Child') return t('child');
  if (L === 'Adult') return t('adult');
  return L;
}
function atlasReqText(it) {
  const parts = [];
  for (const r of (it.requires || [])) {
    if (Array.isArray(r)) parts.push(r.map(x => reqName(x)).join(' / '));
    else parts.push(reqName(r));
  }
  return parts.join('、');
}
function placeForStage(st) { st = (st || '').replace(/_Child|_Adult/, ''); return STAGE_TO_PLACE[st] || null; }

function normalizeSceneName(raw) {
  if (!raw) return {scene: null, ageHint: null};
  let cleaned = String(raw).trim();
  const bm = cleaned.match(/Scene\/([A-Za-z0-9_]+)\/([A-Za-z0-9_]+)/);
  if (bm) cleaned = bm[2] || bm[1] || cleaned;
  else if (cleaned.includes('/')) { const parts = cleaned.split('/').filter(Boolean); cleaned = parts[parts.length - 1] || cleaned; }
  cleaned = cleaned.replace(/\.(bcett|json|byml|bgyml).*$/i, '');
  let ageHint = null;
  if (/_Child(_Alternative)?$/i.test(cleaned)) { ageHint = 'child'; cleaned = cleaned.replace(/_Child(_Alternative)?$/i, ''); }
  else if (/_Adult(_Alternative)?$/i.test(cleaned)) { ageHint = 'adult'; cleaned = cleaned.replace(/_Adult(_Alternative)?$/i, ''); }
  return {scene: cleaned || null, ageHint};
}
function resolveEffectiveScene(scene, x, z) {
  if (scene !== 'HyruleField' || x == null || z == null) return scene;
  if (x >= -165 && x <= -14 && z >= 186 && z <= 305) return 'LonLonRanch';
  if (x >= -350 && x <= -40 && z >= 395 && z <= 620) return 'LakeHylia';
  return scene;
}
function determineDungeonFloor(placeId, y) {
  switch (placeId) {
    case 'espiritu': if (y < 109.5) return '1F'; if (y < 127.5) return '2F'; if (y < 148.0) return '3F'; return '4F';
    case 'deku': if (y < 70.0) return 'S2'; if (y < 90.0) return 'S1'; if (y < 104.0) return '1F'; if (y < 115.0) return '2F'; return '3F';
    case 'dodongos': return y < 105.0 ? '1F' : '2F';
    case 'jabu': if (y < 85.0) return 'S1'; if (y < 94.0) return '1F'; return '2F';
    case 'bosque': if (y < 66.0) return 'S2'; if (y < 90.0) return 'S1'; if (y < 109.0) return '1F'; if (y < 120.0) return '2F'; return '3F';
    case 'fuego': if (y < 124.0) return '1F'; if (y < 142.0) return '2F'; if (y < 164.0) return '3F'; if (y < 182.0) return '4F'; return '5F';
    case 'agua': if (y < 95.0) return 'S1'; if (y < 106.0) return '1F'; if (y < 114.0) return '2F'; return '3F';
    case 'sombra': if (y < 45.0) return 'S4'; if (y < 70.0) return 'S3'; if (y < 87.0) return 'S2'; return 'S1';
    case 'pozo': return y < 94.0 ? 'S2' : 'S1';
    case 'hielo': return 'principal';
    default: return '1F';
  }
}
function determineMapId(place, age, y) {
  if (!place || !place.maps || !place.maps.length) return null;
  if (place.maps.length === 1) return place.maps[0].id;
  const ids = new Set(place.maps.map(mm => mm.id));
  if (ids.has('nino') && ids.has('adulto')) return age === 'child' ? 'nino' : 'adulto';
  if (y != null && Number.isFinite(y)) { const fl = determineDungeonFloor(place.id, y); if (ids.has(fl)) return fl; }
  return place.startMap || place.maps[0].id;
}
function projectToPlaceMap(sceneKey, place, mapId, x, z) {
  if (!place || !place.maps || !place.maps.length || x == null || z == null) return null;
  const pm = place.maps.find(mm => mm.id === mapId) || place.maps[0];
  if (!pm) return null;
  const info = (PROJ && PROJ[sceneKey]) || null;
  const cap = info ? ((info.captureByMapId && info.captureByMapId[pm.id]) || info.capture) : null;
  const vb = pm.viewBox;
  if (cap && vb) {
    const scaleX = cap.scaleX != null ? cap.scaleX : 1260.0 / cap.height;
    const scaleZ = cap.scaleZ != null ? cap.scaleZ : 1260.0 / cap.height;
    const cx = cap.cx != null ? cap.cx : vb[0] + vb[2] / 2 - cap.camX * scaleX;
    const cz = cap.cz != null ? cap.cz : vb[1] + vb[3] / 2 - cap.camZ * scaleZ;
    const sx = cx + x * scaleX, sy = cz + z * scaleZ;
    const fx = Math.max(0.02, Math.min(0.98, (sx - vb[0]) / vb[2]));
    const fy = Math.max(0.02, Math.min(0.98, (sy - vb[1]) / vb[3]));
    return {x: fx, y: fy};
  }
  if (cap) {
    const width = cap.height * (pm.aspect || 1.8);
    const fx = Math.max(0.02, Math.min(0.98, 0.5 + (x - cap.camX) / width));
    const fy = Math.max(0.02, Math.min(0.98, 0.5 + (z - cap.camZ) / cap.height));
    return {x: fx, y: fy};
  }
  return {x: 0.5, y: 0.5};
}
const FLAG_CAT = {soft_soil: ['bean']};
function learnedFlagMap() {
  const m = {};
  if (S && S.collectible_map) for (const r of S.collectible_map) m[r.group_name + ':' + r.bit] = r.item_id;
  return m;
}
function flagBitItems() {
  const out = new Set(); const cm = learnedFlagMap(); const fb = (S && S.flag_bits) || {};
  for (const g in fb) for (const b of fb[g]) { const id = cm[g + ':' + b]; if (id) out.add(id); }
  // Gold Skulltula: complete 100-entry bit -> Ocarina Atlas item map recovered from the
  // game's 1.1.1 rodata hash table (0x2c4230..0x2c4548) + Clawshot's GS catalog.
  if (GS_BITS && Array.isArray(GS_BITS.entries)) for (const b of (fb.gold_skulltula || [])) {
    const e = GS_BITS.entries[b];
    if (e && e.item) out.add(e.item);
  }
  // Heart pieces: protocol bits = NUP MapParam CollectHeartAll first-occurrence order + 4.
  if (HEART_BITS && Array.isArray(HEART_BITS.entries)) for (const b of (fb.heart_pieces || [])) {
    const e = HEART_BITS.entries[b];
    if (e && e.item) out.add(e.item);
  }
  return out;
}
let flagLearnBusy = false;
async function learnFlagMaps() {
  if (flagLearnBusy || !ATLAS || !PROJ || !S || !S.flag_changes || !S.flag_changes.length) return;
  flagLearnBusy = true;
  try {
    const known = learnedFlagMap(); const jobs = [];
    for (const c of S.flag_changes) {
      if (c.direction !== 1) continue;
      const cats = FLAG_CAT[c.group_name]; if (!cats) continue;
      const key = c.group_name + ':' + c.bit; if (known[key]) continue;
      const ns = normalizeSceneName(c.stage); if (!ns.scene) continue;
      const scene = resolveEffectiveScene(ns.scene, c.px, c.pz); const info = PROJ[scene]; if (!info) continue;
      const place = ATLAS.places.find(x => x.id === info.placeId); if (!place) continue;
      const mapId = determineMapId(place, c.is_child ? 'child' : 'adult', c.py);
      const f = projectToPlaceMap(scene, place, mapId, c.px, c.pz); if (!f) continue;
      let best = null, bd = 1e9, second = 1e9;
      for (const it of ATLAS.items) {
        if (!cats.includes(it.cat) || it.place !== place.id || !it.at) continue;
        if (it.at.map && it.at.map !== mapId) continue;
        const d = Math.hypot(it.at.x - f.x, it.at.y - f.y);
        if (d < bd) { second = bd; bd = d; best = it; } else if (d < second) second = d;
      }
      if (best && bd < 0.07 && second > bd * 1.6) {
        jobs.push({group: c.group_name, bit: c.bit, item_id: best.id, place_id: place.id, confidence: Math.max(0, 1 - bd / 0.07), source: 'learning'});
        known[key] = best.id;
      }
    }
    for (const j of jobs) {
      await fetch('/api/collectible-map', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(j)});
    }
    if (jobs.length) {
      const r = await fetch('/api/full', {cache: 'no-store'});
      if (r.ok) { S = await r.json(); if (route === 'map') render(); }
    }
  } catch (e) {}
  flagLearnBusy = false;
}
function mapImageUrl(mapObj) {
  if (!mapObj || !mapObj.image) return null;
  return '/atlas/maps_paper/' + mapObj.image.split('/').pop();
}
function atlasDoneSet() {
  const done = new Set();
  try { (JSON.parse(localStorage.getItem('zn_atlas_done') || '[]')).forEach(x => done.add(x)); } catch (e) {}
  try { for (const id of flagBitItems()) done.add(id); } catch (e) {}
  return done;
}
function placeDoneStat(placeId) {
  if (!ATLAS) return {done: 0, total: 0, pct: 0};
  const items = ATLAS.items.filter(it => it.place === placeId);
  const done = atlasDoneSet();
  const n = items.reduce((a, it) => a + (done.has(it.id) ? 1 : 0), 0);
  return {done: n, total: items.length, pct: items.length ? Math.round(n / items.length * 100) : 0};
}
function overallAreaRowsHtml() {
  if (!ATLAS) return '<div class="note">' + esc(t('atlas_loading')) + '</div>';
  const done = atlasDoneSet();
  const rows = ATLAS.places.map(p => {
    const its = ATLAS.items.filter(it => it.place === p.id);
    const n = its.reduce((a, it) => a + (done.has(it.id) ? 1 : 0), 0);
    return {p: p, n: n, total: its.length, pct: its.length ? Math.round(n / its.length * 100) : 0};
  }).sort((a, b) => (b.pct - a.pct) || (b.n - a.n) || placeName(a.p).localeCompare(placeName(b.p)));
  return rows.map(r => '<div class="area-row"><div class="area-row-main"><span class="an">' + esc(placeName(r.p)) + '</span><span class="ap">' + r.pct + '%</span></div>' +
    '<div class="abar"><i style="width:' + r.pct + '%"></i></div>' + (r.total ? '<div class="ar-sub">' + esc(tf('collected_of', {s: r.n, t: r.total})) + '</div>' : '') + '</div>').join('');
}
function overallPillHtml() {
  return '<button class="overall-pill" data-overall-open><span class="op-chev">⌃</span><span>' + t('overall_completion') + ' <b>' + completionPct() + '%</b></span></button>';
}
function overallSheetHtml() {
  if (!ui.overallOpen) return '';
  return '<div class="map-sheet-bg" data-overall-bg><div class="map-sheet">' +
    '<div class="sheet-grip"></div>' +
    '<div class="sheet-head"><button class="sheet-chev" data-overall-close aria-label="' + esc(t('close')) + '">⌄</button><b>' + t('overall_completion') + '</b><button class="sheet-x" data-overall-close aria-label="' + esc(t('close')) + '">✕</button></div>' +
    '<div class="overall-big">' + completionPct() + '<span>%</span></div>' +
    '<div class="sheet-orn"><span>' + t('area_completion_list') + '</span></div>' +
    '<div class="sheet-area-list">' + overallAreaRowsHtml() + '</div>' +
    '<div class="sheet-note">' + esc(t('area_sheet_note')) + '</div>' +
    '<button class="sheet-close-btn" data-overall-close>' + t('close') + '</button>' +
    '</div></div>';
}
function bindOverall(v) {
  v.querySelectorAll('[data-overall-open]').forEach(b => b.addEventListener('click', () => { ui.overallOpen = true; render(); }));
  const bg = v.querySelector('.map-sheet-bg');
  if (bg) bg.addEventListener('click', ev => { if (ev.target === bg || ev.target.closest('[data-overall-close]')) { ui.overallOpen = false; render(); } });
}
function drawLiveOverlay(c, pts, cur, deg, showTrail, clear) {
  if (!c) return;
  const w = c.clientWidth || 340, h = c.clientHeight || 300, dpr = Math.min(2, window.devicePixelRatio || 1);
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (clear !== false) ctx.clearRect(0, 0, w, h);
  if (showTrail !== false && pts && pts.length > 1) {
    const drawPath = () => { ctx.beginPath(); ctx.moveTo(pts[0].x * w, pts[0].y * h); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x * w, pts[i].y * h); ctx.stroke(); };
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.lineWidth = 4.5; ctx.strokeStyle = 'rgba(58,33,10,.55)'; drawPath();
    ctx.lineWidth = 2.2; ctx.strokeStyle = '#ff7f55'; drawPath();
    ctx.fillStyle = '#ffe7cb'; ctx.beginPath(); ctx.arc(pts[0].x * w, pts[0].y * h, 3.2, 0, 7); ctx.fill();
  }
  if (cur) {
    const x = cur.x * w, y = cur.y * h;
    ctx.beginPath(); ctx.arc(x, y, 13, 0, 7); ctx.fillStyle = 'rgba(214,58,32,.22)'; ctx.fill();
    ctx.save(); ctx.translate(x, y); ctx.rotate((deg || 0) * Math.PI / 180);
    ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(8.5, 9); ctx.lineTo(0, 5); ctx.lineTo(-8.5, 9); ctx.closePath();
    ctx.fillStyle = '#d63a20'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff3d0'; ctx.stroke();
    ctx.restore();
  }
}
function computeLiveInfo(showEra) {
  if (!ATLAS || !PROJ) return null;
  const m = (S && S.map) || {};
  if (!m.stage_id) return null;
  const p = m.player_pos || []; const fr = m.player_front || [];
  const deg = Math.atan2(fr[0] || 0, fr[2] || 0) * 180 / Math.PI;
  const curEra = m.is_child ? 'child' : 'adult';
  const ns = normalizeSceneName(m.stage_id);
  const scene = resolveEffectiveScene(ns.scene, p[0], p[2]);
  const info = PROJ[scene] || null;
  const placeId = (info && info.placeId) || placeForStage(m.stage_id);
  const place = placeId ? ATLAS.places.find(x => x.id === placeId) : null;
  if (!place || !place.maps || !place.maps.length) return null;
  let mapId = (ui.liveMapPlace === place.id) ? ui.liveMapId : null;
  if (!mapId || !place.maps.some(mm => mm.id === mapId)) mapId = determineMapId(place, curEra, p[1]);
  const mapObj = place.maps.find(mm => mm.id === mapId) || place.maps[0];
  if (!mapObj) return null;
  mapId = mapObj.id;
  const curFrac = projectToPlaceMap(scene, place, mapId, p[0], p[2]);
  const trailFrac = [];
  for (const tp of (S && S.trail) || []) {
    if (showEra && ((tp.child ? 'child' : 'adult') !== showEra)) continue;
    const tn = normalizeSceneName(tp.stage); if (!tn.scene) continue;
    const ts = resolveEffectiveScene(tn.scene, tp.x, tp.z);
    const tinfo = PROJ[ts]; if (!tinfo || tinfo.placeId !== place.id) continue;
    const tmid = determineMapId(place, tp.child ? 'child' : 'adult', tp.y);
    if (tmid !== mapId) continue;
    const f = projectToPlaceMap(ts, place, mapId, tp.x, tp.z);
    if (f) trailFrac.push(f);
  }
  return {m, p, fr, deg, curEra, scene, place, mapId, mapObj, curFrac, trailFrac: trailFrac.slice(-400)};
}
function ensureAtlas() {
  if (ATLAS || atlasLoading) return;
  atlasLoading = true;
  Promise.all([fetch('/atlas.json', {cache: 'no-store'}), fetch('/atlas/projection.json', {cache: 'no-store'}),
    fetch('/atlas/gs_bits.json', {cache: 'no-store'}).then(r => r.ok ? r.json() : null).catch(() => null),
    fetch('/atlas/heart_pieces_bits.json', {cache: 'no-store'}).then(r => r.ok ? r.json() : null).catch(() => null)])
    .then(rs => Promise.all([rs[0].json(), rs[1].json(), rs[2], rs[3]]))
    .then(arr => { ATLAS = arr[0]; PROJ = arr[1]; GS_BITS = arr[2]; HEART_BITS = arr[3]; atlasLoading = false; render(); })
    .catch(() => { atlasLoading = false; });
}
let HALL_ENEMIES = null, hallLoading = false;
function ensureHall() {
  if (HALL_ENEMIES || hallLoading) return;
  hallLoading = true;
  fetch('/atlas/hall_enemies.json', {cache: 'no-store'}).then(r => r.json())
    .then(d => { HALL_ENEMIES = d; hallLoading = false; if (route === 'hall') render(); })
    .catch(() => { hallLoading = false; });
}
function mapTabs() {
  const mv = ui.mapview === 'live' ? 'live' : (ui.mapview === 'atlas' ? 'atlas' : 'world');
  return '<div class="tabs map-tabs"><div class="tab ' + (mv === 'world' ? 'on' : '') + '" data-tab="mapview:world">' + t('map_world') + '</div><div class="tab ' + (mv === 'atlas' ? 'on' : '') + '" data-tab="mapview:atlas">' + t('map_atlas') + '</div><div class="tab ' + (mv === 'live' ? 'on' : '') + '" data-tab="mapview:live">' + t('map_live') + '</div></div>';
}
function drawAtlas(c, items, done, selId, placeLabel, hasBg) {
  const w = c.clientWidth || 340, h = c.clientHeight || 300, dpr = Math.min(2, window.devicePixelRatio || 1);
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (!hasBg) {
    ctx.strokeStyle = 'rgba(120,90,50,.14)'; ctx.lineWidth = 1;
    for (let x = 20; x < w; x += 36) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 20; y < h; y += 36) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  }
  atlasPins = [];
  for (const it of items) {
    if (!it.at) continue;
    const x = (it.at.x || 0) * w, y = (it.at.y || 0) * h;
    const dn = done.has(it.id);
    const col = dn ? '#d9b464' : (CAT_COLOR[it.cat] || '#888');
    if (it.id === selId) {
      ctx.beginPath(); ctx.arc(x, y, 13, 0, 7); ctx.fillStyle = 'rgba(255,231,203,.3)'; ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, 13, 0, 7); ctx.lineWidth = 1.5; ctx.strokeStyle = '#3a2410'; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(x, y, 8.2, 0, 7); ctx.fillStyle = 'rgba(42,26,10,.9)'; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, 6.8, 0, 7); ctx.fillStyle = col; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, 6.1, 0, 7); ctx.lineWidth = 1.3; ctx.strokeStyle = 'rgba(255,243,208,.92)'; ctx.stroke();
    if (dn) { ctx.fillStyle = '#2a1a0c'; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('✓', x, y + 0.5); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; }
    atlasPins.push({id: it.id, x, y});
  }
  if (!hasBg) { ctx.fillStyle = 'rgba(60,40,20,.8)'; ctx.font = '12px sans-serif'; ctx.fillText(placeLabel, 10, 16); }
}
function viewAtlas(v) {
  if (!ATLAS || !PROJ) { mapViewState = null; ensureAtlas(); v.innerHTML = mapTabs() + '<div class="card"><div class="note">' + t('atlas_loading') + '</div></div>'; return; }
  const done = atlasDoneSet();
  const live0 = computeLiveInfo(null);
  const curPlace = live0 ? live0.place.id : placeForStage((S && S.map && S.map.stage_id) || '');
  const placeId = ui.atlasPlace || curPlace || 'kokiri';
  const place = ATLAS.places.find(p => p.id === placeId) || ATLAS.places[0];
  const cat = ui.atlasCat || 'all'; const age = ui.atlasAge || 'all'; const only = !!ui.atlasOnly;
  const filtersOpen = ui.atlasFilters === true;
  const ageOk = it => age === 'all' || (age === 'child' ? (it.age === 'child' || it.age === 'both' || !it.age) : (it.age === 'adult' || it.age === 'both' || !it.age));
  const placeItems = ATLAS.items.filter(it => it.place === place.id);
  const pstat = placeDoneStat(place.id);
  const maps = place.maps || [];
  let mapId = ui.atlasMap;
  if (!maps.some(m => m.id === mapId)) {
    const liveMapId = (live0 && live0.place.id === place.id) ? live0.mapId : null;
    const mapWithItems = maps.find(m => placeItems.some(it => it.at && it.at.map === m.id));
    mapId = liveMapId || (mapWithItems && mapWithItems.id) || place.startMap || (maps[0] && maps[0].id) || 'principal';
  }
  const mapMeta = maps.find(m => m.id === mapId) || null;
  const mapItems = placeItems.filter(it => !it.at || !it.at.map || it.at.map === mapId);
  const items = mapItems.filter(it => (cat === 'all' || it.cat === cat) && ageOk(it) && (!only || !done.has(it.id)));
  let sel = ui.atlasSel && items.find(x => x.id === ui.atlasSel);
  if (!sel) sel = items[0] || null;
  const placeOpts = ATLAS.places.map(p => '<option value="' + p.id + '"' + (p.id === place.id ? ' selected' : '') + '>' + esc(placeName(p)) + '</option>').join('');
  const catChips = ['all'].concat(ATLAS.categories.map(c => c.key)).map(k => '<span class="pill ' + (cat === k ? 'gold' : '') + '" data-atlas-cat="' + k + '">' + (k === 'all' ? t('atlas_all') : esc(catName(k))) + ' ' + (k === 'all' ? mapItems.length : mapItems.filter(i => i.cat === k).length) + '</span>').join('');
  const ageChips = '<div class="segmented age-seg">' + [['all', t('atlas_age_any')], ['child', t('child')], ['adult', t('adult')]].map(([k, l]) => '<span class="segbtn ' + (age === k ? 'on' : '') + '" data-atlas-age="' + k + '">' + l + '</span>').join('') + '</div>';
  const onlyChip = '<span class="pill ' + (only ? 'gold' : '') + '" data-atlas-only="1">' + t('atlas_only') + '</span>';
  const mapChips = maps.length > 1 ? '<div class="chiprow" style="margin-top:4px">' + maps.map(m => '<span class="pill ' + (m.id === mapId ? 'gold' : '') + '" data-atlas-map="' + m.id + '">' + esc(atlasMapLabel(m)) + '</span>').join('') + '</div>' : '';
  const bg = mapMeta && mapMeta.image ? '/atlas/maps_paper/' + mapMeta.image.split('/').pop() : null;
  const bgAspect = (mapMeta && mapMeta.aspect) ? mapMeta.aspect : 1.8;
  const liveOnMap = (live0 && live0.place.id === place.id && live0.mapId === mapId) ? live0 : null;
  mapViewState = {kind: 'atlas', stage: (S && S.map && S.map.stage_id) || '', placeId: place.id, mapId: mapId, items: items, done: done, selId: sel && sel.id, placeLabel: placeName(place), hasBg: !!bg, liveDrawn: !!liveOnMap, autoN: flagBitItems().size};
  const ageLabel = it => it.age === 'child' ? t('child') : it.age === 'adult' ? t('adult') : t('atlas_age_any');
  let detail = '<div class="card"><div class="note">' + t('none') + '</div></div>';
  if (sel) {
    const reqs = esc(atlasReqText(sel));
    detail = '<div class="card"><div class="row sp"><div><div class="label">' + esc(catName(sel.cat)) + ' · ' + esc(placeName(place)) + (sel.age ? ' · ' + ageLabel(sel) : '') + (sel.night ? ' · ' + t('atlas_night') : '') + '</div>' +
      '<div class="big" style="font-size:18px">' + esc(atlasItemName(sel)) + '</div></div>' +
      '<button class="btn ' + (done.has(sel.id) ? 'primary' : 'dark') + '" data-atlas-toggle="' + sel.id + '">' + (done.has(sel.id) ? t('atlas_marked') : t('atlas_mark')) + '</button></div>' +
      '<div class="note" style="margin-top:8px">' + esc(atlasItemDesc(sel)) + '</div>' +
      (reqs ? '<div class="tiny" style="margin-top:6px">' + t('atlas_requirements') + '：' + reqs + '</div>' : '') + '</div>';
  }
  v.innerHTML = mapTabs() +
    '<div class="map-layout"><div class="map-left">' +
    '<div class="areahead"><div><div class="label">' + t('map_atlas') + '</div><h2 class="area">' + esc(placeName(place)) + '</h2></div>' +
      '<div class="area-pct"><b>' + pstat.pct + '%</b><span>' + t('region_completion') + '</span></div></div>' +
    '<div class="card map-control-card"><div class="row sp"><b>' + t('map_atlas') + '</b><span class="pill gold">' + esc(tf('atlas_tracked', {n: done.size})) + '</span></div>' +
    '<div class="row map-area-row"><span class="label">' + t('atlas_place') + '</span><select id="atlasPlace" class="sel">' + placeOpts + '</select></div>' +
    '<div class="atlas-filters"' + (filtersOpen ? '' : ' style="display:none"') + '><div class="chiprow" style="margin-top:7px">' + catChips + '</div>' +
    '<div class="atlas-filter-row">' + ageChips + onlyChip + '</div>' + mapChips + '</div></div>' +
    '<div class="mapwrap atlasmap' + (bg ? '' : ' parchment') + '" style="aspect-ratio:' + bgAspect + ';--ar:' + bgAspect + '">' +
      (bg ? '<img class="atlas-bg" src="' + bg + '" alt="">' : '') +
      '<canvas id="atlasCanvas"></canvas>' +
      '<div class="mapbtns"><button class="mapbtn filter ' + (filtersOpen ? 'on' : '') + '" data-atlas-filters="1" title="' + esc(t('filters')) + '" aria-label="' + esc(t('filters')) + '">☰</button></div></div>' +
    '</div><div class="map-right">' +
    '<div class="tiny map-hint" style="margin:0 2px 8px">' + t('atlas_tap') + '</div>' + detail +
    '<div class="card"><b>' + esc(tf('atlas_items_n', {n: items.length})) + '</b>' +
    items.map(it => '<div class="item row sp" data-atlas-pick="' + it.id + '" style="cursor:pointer"><span>' + (done.has(it.id) ? '✓ ' : '') + esc(atlasItemName(it)) + '</span><span class="tiny">' + esc(catName(it.cat)) + '</span></div>').join('') + '</div>' +
    '<div class="tiny" style="margin:4px 2px">' + t('atlas_source') + '</div>' +
    '</div></div>' + overallPillHtml() + overallSheetHtml();
  const cv = $('#atlasCanvas');
  if (cv) {
    drawAtlas(cv, items, done, sel && sel.id, placeName(place), !!bg);
    if (liveOnMap) drawLiveOverlay(cv, liveOnMap.trailFrac, liveOnMap.curFrac, liveOnMap.deg, ui.mapTrail !== false, false);
    cv.addEventListener('click', ev => {
      const r = cv.getBoundingClientRect(); const x = ev.clientX - r.left, y = ev.clientY - r.top;
      let best = null, bd = 20 * 20;
      for (const p of atlasPins) { const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y); if (d < bd) { bd = d; best = p; } }
      if (best) { ui.atlasSel = best.id; render(); }
    });
  }
  const psel = $('#atlasPlace'); if (psel) psel.addEventListener('change', () => { ui.atlasPlace = psel.value; ui.atlasMap = null; ui.atlasSel = null; render(); });
  v.querySelectorAll('[data-atlas-cat]').forEach(b => b.addEventListener('click', () => { ui.atlasCat = b.dataset.atlasCat; ui.atlasSel = null; render(); }));
  v.querySelectorAll('[data-atlas-age]').forEach(b => b.addEventListener('click', () => { ui.atlasAge = b.dataset.atlasAge; ui.atlasSel = null; render(); }));
  v.querySelectorAll('[data-atlas-only]').forEach(b => b.addEventListener('click', () => { ui.atlasOnly = !ui.atlasOnly; ui.atlasSel = null; render(); }));
  v.querySelectorAll('[data-atlas-map]').forEach(b => b.addEventListener('click', () => { ui.atlasMap = b.dataset.atlasMap; ui.atlasSel = null; render(); }));
  v.querySelectorAll('[data-atlas-filters]').forEach(b => b.addEventListener('click', () => { ui.atlasFilters = !(ui.atlasFilters === true); render(); }));
  v.querySelectorAll('[data-atlas-pick]').forEach(b => b.addEventListener('click', () => { ui.atlasSel = b.dataset.atlasPick; render(); }));
  v.querySelectorAll('[data-atlas-toggle]').forEach(b => b.addEventListener('click', () => {
    const s = new Set(); try { (JSON.parse(localStorage.getItem('zn_atlas_done') || '[]')).forEach(x => s.add(x)); } catch (e) {}
    if (s.has(b.dataset.atlasToggle)) s.delete(b.dataset.atlasToggle); else s.add(b.dataset.atlasToggle);
    localStorage.setItem('zn_atlas_done', JSON.stringify(Array.from(s))); render();
  }));
  bindOverall(v);
}


/* ------------------------------------------------------------ world overview */
function worldAddStageToSet(st, set) {
  if (!st) return;
  const raw = String(st).trim();
  if (!raw || raw === 'LoadSaveData' || raw === 'zone') return;
  const ns = normalizeSceneName(raw);
  const scene = ns.scene || raw;
  let pid = placeForStage(raw) || placeForStage(scene);
  if (!pid && scene === 'HyruleField') pid = 'llanura';
  if (pid) set.add(pid);
}
function worldUnlockedSet() {
  const out = new Set();
  if (!ATLAS) return out;
  const s = S || {};
  if (s.map && s.map.stage_id) worldAddStageToSet(s.map.stage_id, out);
  for (const k of Object.keys(s.stages || {})) worldAddStageToSet(k, out);
  for (const k of (s.stage_log || [])) worldAddStageToSet(k, out);
  for (const tp of (s.trail || [])) if (tp && tp.stage) worldAddStageToSet(tp.stage, out);
  for (const e of (s.events || [])) {
    if (e && e.kind === 'map sync') {
      const mm = String(e.text || '').match(/^stage (\S+)/);
      if (mm) worldAddStageToSet(mm[1], out);
    }
  }
  const live = computeLiveInfo(null);
  if (live && live.place) out.add(live.place.id);
  const done = atlasDoneSet();
  for (const it of ATLAS.items) if (done.has(it.id)) out.add(it.place);
  const dungeonZone = {deku: 'kokiri', dodongos: 'sendero', jabu: 'fuente', bosque: 'prado', fuego: 'crater', agua: 'lago', sombra: 'cementerio', espiritu: 'coloso', pozo: 'kakariko', hielo: 'fuente', gerudo: 'fortaleza', ganon: 'castillo'};
  for (const d in dungeonZone) if (out.has(d)) out.add(dungeonZone[d]);
  return out;
}
function drawWorldFog(c, unlocked) {
  if (!c) return;
  const w = c.clientWidth || 340, h = c.clientHeight || 250;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, 'rgba(48,34,20,.985)'); g.addColorStop(.45, 'rgba(64,47,28,.975)'); g.addColorStop(1, 'rgba(39,28,16,.99)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  let seed = 0xC0FFEE;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const n = Math.max(26, Math.round(w * h / 3800));
  for (let i = 0; i < n; i++) {
    const x = rnd() * w, y = rnd() * h, r = (0.06 + rnd() * 0.16) * w;
    const gg = ctx.createRadialGradient(x, y, r * 0.15, x, y, r);
    const a = 0.12 + rnd() * 0.2;
    gg.addColorStop(0, 'rgba(213,191,148,' + a.toFixed(3) + ')');
    gg.addColorStop(.55, 'rgba(155,128,86,' + (a * .55).toFixed(3) + ')');
    gg.addColorStop(1, 'rgba(90,67,40,0)');
    ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  }
  const vg = ctx.createRadialGradient(w / 2, h / 2, w * .33, w / 2, h / 2, w * .74);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(15,10,5,.38)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'destination-out';
  for (const p of unlocked) {
    if (!p.pin) continue;
    const x = p.pin.x * w, y = p.pin.y * h;
    const r = (p.kind === 'dungeon' ? 0.050 : 0.088) * w;
    const hole = ctx.createRadialGradient(x, y, 0, x, y, r * 1.18);
    hole.addColorStop(0, 'rgba(0,0,0,1)'); hole.addColorStop(.56, 'rgba(0,0,0,1)'); hole.addColorStop(.82, 'rgba(0,0,0,.68)'); hole.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = hole; ctx.beginPath(); ctx.arc(x, y, r * 1.18, 0, 7); ctx.fill();
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI * 2 + (((p.id.charCodeAt(0) || 65) % 7) * .5);
      const rr = r * (.48 + .16 * Math.sin(k * 2.1 + p.id.length));
      const hx = x + Math.cos(ang) * r * .48, hy = y + Math.sin(ang) * r * .48;
      const hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, rr);
      hg.addColorStop(0, 'rgba(0,0,0,.96)'); hg.addColorStop(.6, 'rgba(0,0,0,.65)'); hg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(hx, hy, rr, 0, 7); ctx.fill();
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}
function viewWorld(v) {
  if (!ATLAS || !PROJ) { mapViewState = null; ensureAtlas(); v.innerHTML = mapTabs() + '<div class="card"><div class="note">' + t('atlas_loading') + '</div></div>'; return; }
  const unlocked = worldUnlockedSet();
  const live0 = computeLiveInfo(null);
  const curId = live0 && live0.place ? live0.place.id : null;
  let selId = ui.worldSel;
  if (!selId || !unlocked.has(selId)) selId = (curId && unlocked.has(curId)) ? curId : (unlocked.size ? unlocked.values().next().value : null);
  const sel = selId ? ATLAS.places.find(p => p.id === selId) : null;
  const pstat = sel ? placeDoneStat(sel.id) : null;
  mapViewState = {kind: 'world', stage: (S && S.map && S.map.stage_id) || ''};
  const pinsHtml = ATLAS.places.filter(p => unlocked.has(p.id)).map(p => {
    const st = placeDoneStat(p.id); const isCur = p.id === curId; const isSel = p.id === selId;
    return '<button class="world-pin' + (p.kind === 'dungeon' ? ' dng' : '') + (isCur ? ' current' : '') + (isSel ? ' sel' : '') + '" data-world-place="' + p.id + '" style="left:' + (p.pin.x * 100).toFixed(2) + '%;top:' + (p.pin.y * 100).toFixed(2) + '%" title="' + esc(placeName(p) + ' · ' + st.pct + '%') + '"><span class="wp-dot"></span><span class="wp-label">' + esc(placeName(p)) + '</span>' + (isCur ? '<span class="wp-here">' + esc(t('world_here')) + '</span>' : '') + '</button>';
  }).join('');
  const unlockedList = Array.from(unlocked).map(id => ATLAS.places.find(p => p.id === id)).filter(Boolean).sort((a, b) => (placeDoneStat(b.id).pct - placeDoneStat(a.id).pct) || placeName(a).localeCompare(placeName(b)));
  const intro = sel ? ((LANG === 'zh' && sel.zh && sel.zh.intro) ? sel.zh.intro : (sel.intro || '')) : '';
  v.innerHTML = mapTabs() +
    '<div class="areahead worldhead"><div><div class="label">' + t('map_world') + '</div><h2 class="area">' + esc(LANG === 'zh' ? '海拉鲁全境' : 'Hyrule') + '</h2></div>' +
      '<div class="area-pct"><b>' + unlocked.size + ' / ' + ATLAS.places.length + '</b><span>' + esc(t('world_regions')) + '</span></div></div>' +
    '<div class="worldwrap">' +
      '<img class="world-bg" src="/atlas/hyrule-full.webp" alt="">' +
      '<canvas id="worldFog"></canvas>' + pinsHtml +
      '<div class="world-hint">' + esc(t('world_hint')) + '</div>' +
      (unlocked.size < ATLAS.places.length ? '<div class="world-badge">' + esc(tf('world_locked_n', {n: ATLAS.places.length - unlocked.size})) + '</div>' : '') +
    '</div>' +
    (sel ? '<div class="card world-info"><div class="row sp"><div><div class="label">' + t('world_selected') + '</div><div class="big" style="font-size:21px">' + esc(placeName(sel)) + '</div></div>' +
      '<div class="area-pct"><b>' + (pstat ? pstat.pct : 0) + '%</b><span>' + t('region_completion') + '</span></div></div>' +
      '<div class="note" style="margin-top:6px">' + esc(intro) + '</div>' +
      '<div class="row sp" style="margin-top:10px"><span class="label">' + esc(tf('collected_of', {s: pstat ? pstat.done : 0, t: pstat ? pstat.total : 0})) + '</span>' +
      '<button class="btn primary" data-world-open="' + sel.id + '">' + esc(t('world_open')) + '</button></div></div>' : '') +
    '<div class="card"><div class="row sp"><b>' + t('world_unlocked_list') + '</b><span class="label">' + esc(tf('world_locked_n', {n: ATLAS.places.length - unlocked.size})) + '</span></div>' +
      '<div class="world-grid">' + unlockedList.map(p => { const st = placeDoneStat(p.id); return '<button class="world-chip" data-world-place="' + p.id + '"><span>' + esc(placeName(p)) + '</span><b>' + st.pct + '%</b></button>'; }).join('') +
      (!unlockedList.length ? '<div class="note">' + t('none') + '</div>' : '') + '</div></div>' +
    overallPillHtml() + overallSheetHtml();
  const cv = $('#worldFog'); if (cv) drawWorldFog(cv, unlockedList);
  v.querySelectorAll('[data-world-place]').forEach(b => b.addEventListener('click', () => { ui.worldSel = b.dataset.worldPlace; render(); }));
  v.querySelectorAll('[data-world-open]').forEach(b => b.addEventListener('click', () => { ui.atlasPlace = b.dataset.worldOpen; ui.atlasMap = null; ui.atlasSel = null; ui.mapview = 'atlas'; render(); }));
  bindOverall(v);
}

/* ------------------------------------------------------------------ views */
function viewHome(v) {
  v.innerHTML = '<section class="home">' +
    '<div class="home-top"><div class="ht-left"><img class="ht-icon" src="/assets/zeldanotes/icons/ocarina.png" alt=""><span>' + esc(t('titles')) + '</span></div>' +
    '<button class="ht-menu" data-go="settings" aria-label="menu">···</button></div>' +
    '<div class="home-logo"><img class="home-logo-img" src="/assets/zeldanotes/mv_logo_4.webp" alt="' + esc(t('subtitle')) + '"><span class="hl-sub">ZELDA NOTES</span></div>' +
    '<div class="home-grid">' + TILES.map(([id, key]) =>
      '<button class="home-tile" data-go="' + id + '"><img src="/assets/zeldanotes/icons/' + (PAGE_ICON[id] || 'map') + '.png" alt="" loading="lazy"><span class="cap">' + esc(t(key)) + '</span>' +
      (isNew(id) ? '<span class="ndot"></span>' : '') + '</button>').join('') + '</div>' +
    '<div class="home-links"><button class="home-link" data-go="history">◷ ' + esc(t('tile_history')) + '</button><button class="home-link" data-go="settings">⚙ ' + esc(t('tile_settings')) + '</button></div>' +
    '<div class="home-foot" id="homeFoot">' + (S ? tf('home_foot', {l: S.logins, d: S.counters.docs, u: S.counters.uploads, r: S.counters.reports}) : t('home_wait')) + '</div>' +
    '</section>';
}

function viewMap(v) {
  if (ui.mapview === 'atlas') { viewAtlas(v); return; }
  if (ui.mapview !== 'live') { viewWorld(v); return; }
  if (!ATLAS || !PROJ) ensureAtlas();
  const m = (S && S.map) || {}; const p = m.player_pos || []; const fr = m.player_front || [];
  const stages = S && S.stages ? Object.entries(S.stages).sort((a, b) => b[1].last - a[1].last) : [];
  const ev = (S && S.events || []).filter(e => e.kind === 'map sync' && /^stage /.test(e.text)).slice(-6).reverse();
  const deg = Math.atan2(fr[0] || 0, fr[2] || 0) * 180 / Math.PI;
  const coll = [['gold_skulltula', 100, t('unit_skull')], ['heart_pieces', 36, t('unit_heart')], ['treasure_box', 184, t('unit_chest')], ['defeated_enemy', 128, t('unit_enemies')]];
  const curEra = m.stage_id ? (m.is_child ? 'child' : 'adult') : null;
  const showEra = ui.mapEra || null;
  const showTrail = ui.mapTrail !== false;
  const follow = ui.mapFollow === true;
  const eraLabel = showEra ? (showEra === 'child' ? t('child') : t('adult')) : '';

  // vector map for the current area + projected player/trail
  const live = computeLiveInfo(showEra);
  const place = live ? live.place : null;
  const mapObj = live ? live.mapObj : null;
  const mapId = live ? live.mapId : null;
  const curFrac = live ? live.curFrac : null;
  const trailFrac = live ? live.trailFrac : [];
  const mapImg = (mapObj && mapObj.image && curFrac) ? mapImageUrl(mapObj) : null;
  const aspect = mapObj && (mapObj.aspect || (mapObj.viewBox ? mapObj.viewBox[2] / mapObj.viewBox[3] : 1.8));
  const pstat = place ? placeDoneStat(place.id) : null;
  const mapChips = (place && place.maps && place.maps.length > 1) ? '<div class="chiprow" style="margin:2px 0 6px">' + place.maps.map(mm => '<span class="pill ' + (mm.id === mapId ? 'gold' : '') + '" data-livemap="' + mm.id + '">' + esc(atlasMapLabel(mm)) + '</span>').join('') + '</div>' : '';
  mapViewState = {kind: 'live', stage: m.stage_id || '', placeId: place ? place.id : null, mapId: mapId, hasVector: !!mapImg};

  v.innerHTML =
    mapTabs() +
    '<div class="map-layout"><div class="map-left">' +
    '<div class="areahead"><div><div class="label">' + t('cur_scene') + '</div><h2 class="area">' + esc(place ? placeName(place) : stageName(m.stage_id)) + '</h2></div>' +
    '<div class="area-head-right">' + (showEra ? '<span class="pill">' + esc(tf('era_filter', {e: eraLabel})) + '</span>' : '') +
      (pstat ? '<div class="area-pct"><b>' + pstat.pct + '%</b><span>' + t('region_completion') + '</span></div>' : '') + '</div></div>' +
    mapChips +
    '<div class="mapwrap ' + (mapImg ? 'atlasmap' : 'parchment') + '"' + (mapImg ? ' style="aspect-ratio:' + aspect + ';--ar:' + aspect + '"' : '') + '>' +
      (mapImg ? '<img class="atlas-bg" src="' + mapImg + '" alt="">' : '') +
      '<canvas id="mapCanvas"' + (mapImg ? '' : ' style="height:300px"') + '></canvas>' +
      '<div class="mapbtns">' +
        (!mapImg ? '<button class="mapbtn" data-map-action="recenter" title="' + t('recenter') + '">⌖</button>' : '') +
        '<button class="mapbtn ' + (showTrail ? 'on' : '') + '" data-map-action="trail" title="' + t('filter_trail') + '">≡</button>' +
      '</div>' +
      (showEra && curEra && showEra !== curEra ? '<button class="erapill" data-map-action="era-reset">' + t('switch_era') + '</button>' : '') +
    '</div>' +
    '<div class="era-row">' + ['child', 'adult'].map(e => '<span class="pill ' + (showEra === e ? 'gold' : '') + '" data-map-era="' + e + '">' + (e === 'child' ? t('child') : t('adult')) + '</span>').join('') +
      '<span class="tiny">' + t('trail_note') + '</span></div>' +
    '</div><div class="map-right">' +
    '<details class="areacoll"><summary><span class="pill gold">' + esc(tf('area_completion', {n: completionPct()})) + ' ▾</span></summary><div class="card">' +
      coll.map(([k, tot, nm]) => {
        const val = Math.min(tot, flagSet(k));
        return '<div style="margin-top:8px"><div class="row sp"><span>' + esc(nm) + '</span><span class="label">' + esc(tf('collected_of', {s: val, t: tot})) + '</span></div>' +
          '<div class="bar"><i style="width:' + Math.round(val / tot * 100) + '%"></i></div></div>';
      }).join('') + '</div></details>' +
    '<div class="card parchment"><div class="row sp"><div class="big mono" id="liveCoords" style="font-size:21px">x ' + f2(p[0]) + ' &nbsp; y ' + f2(p[1]) + ' &nbsp; z ' + f2(p[2]) + '</div>' +
      '<span class="compass" id="liveCompass" style="display:inline-block;font-size:22px;font-weight:700;color:#7a4a14;transform:rotate(' + deg.toFixed(0) + 'deg)">↑</span></div>' +
      '<div class="label">' + [m.stage_id ? (m.is_child ? t('child') : t('adult')) : '', m.stage_id ? (m.is_indoor ? t('indoor') : t('outdoor')) : '', m.stage_id ? t('facing') + ' (' + f2(fr[0]) + ', ' + f2(fr[2]) + ')' : '', m.game_session_id ? t('session') + ' ' + m.game_session_id : '', m.zone_id ? t('zone_label') + ' ' + m.zone_id : ''].filter(Boolean).join(' · ') + '</div></div>' +
    '<div class="card"><div class="row sp"><b>' + t('areas') + '</b><span class="label">' + tf('visited_n', {n: stages.length}) + '</span></div>' +
    (stages.length ? stages.map(([k, o]) => '<div class="item"><span class="kind">' + esc(stageName(k)) + '</span><span class="time">' + esc(tf('visits', {n: o.n, t: fmtT(o.last)})) + '</span></div>').join('') : '<div class="note">' + t('none') + '</div>') + '</div>' +
    '<div class="card"><b>' + t('recent_changes') + '</b>' + (ev.length ? ev.map(e => '<div class="item"><span class="time">' + esc(fmtT(e.ts)) + '</span>' + esc(eventText(e)) + '</div>').join('') : '<div class="note">' + t('none') + '</div>') + '</div>' + '</div></div>' +
    overallPillHtml() + overallSheetHtml();
  const c = $('#mapCanvas');
  if (c) {
    if (mapImg) drawLiveOverlay(c, trailFrac, curFrac, deg, showTrail);
    else drawTrail(c, S ? S.trail : [], m.stage_id || '', {era: showEra || undefined, follow, deg, showTrail});
  }
  v.querySelectorAll('[data-map-action]').forEach(b => b.addEventListener('click', () => {
    const a = b.dataset.mapAction;
    if (a === 'recenter') ui.mapFollow = !ui.mapFollow;
    else if (a === 'trail') ui.mapTrail = !(ui.mapTrail !== false);
    else if (a === 'era-reset') ui.mapEra = null;
    render();
  }));
  v.querySelectorAll('[data-map-era]').forEach(b => b.addEventListener('click', () => {
    ui.mapEra = ui.mapEra === b.dataset.mapEra ? null : b.dataset.mapEra; render();
  }));
  v.querySelectorAll('[data-livemap]').forEach(b => b.addEventListener('click', () => {
    ui.liveMapPlace = place ? place.id : null; ui.liveMapId = b.dataset.livemap; render();
  }));
  bindOverall(v);
}

const RUMOR_ICONS = ['🪨', '🕳️', '🐄', '🐸', '🕷️', '🧰', '❤️', '👻', '🧚', '🎶', '🛒', '⏳'];
const RUMORS = {
  en: [
    'They say a stone at the edge of the village answers a certain melody with a secret…',
    'They say a patch of soft soil hides a golden shadow underneath…',
    'They say a cow in a quiet barn loves to hear a song…',
    'They say frogs gather by the water after the rain, waiting for a tune…',
    'They say if you listen for scratching on a wall at night, something golden is above you…',
    'They say a chest sits somewhere no one has opened yet…',
    'They say someone hid a piece of a heart high above the ground…',
    'They say strange things wander the graveyard at night…',
    'They say a great fairy appears when you throw something into a cave…',
    'They say someone is waiting for a song of their own…',
    'They say a merchant in the market sells curious things…',
    'They say a melody of time opens a hidden door in a temple…',
  ],
  zh: [
    '听说村口有块石头，只要吹对旋律，它就会告诉你一个秘密……',
    '听说某处松软的泥土下面，藏着金色的影子……',
    '听说安静的牧场里，有一头奶牛很喜欢听人吹歌……',
    '听说雨后的水边会聚着几只青蛙，它们在等一首曲子……',
    '听说夜里留意墙上的沙沙声，抬头就会看到金色的东西……',
    '听说某个角落有一只从没被人打开过的宝箱……',
    '听说有人把心之碎片藏在了很高的地方……',
    '听说夜里墓地里会有奇怪的东西出没……',
    '听说往洞窟里丢点东西，就会有位大妖精现身……',
    '听说有个人一直等着有人为他吹一首专属的曲子……',
    '听说集市里有位商人，卖的东西都挺稀奇……',
    '听说神殿里有一首关于时间的旋律，能打开隐藏的门……',
  ],
};
function gossipLocal() { try { return JSON.parse(localStorage.getItem('zn_gossip_local') || '[]'); } catch (e) { return []; } }
function viewGossip(v) {
  const tab = ui.gossip || 'quests';
  const ep = flagObj('episode'), kn = flagObj('knowledge');
  const bits = bitsOfHex(ep ? ep.hex : '').slice(0, 100);
  while (bits.length < 100) bits.push(0);
  const localSet = new Set(gossipLocal());
  const isFound = i => !!bits[i] || localSet.has(i);
  const foundIdx = []; for (let i = 0; i < 100; i++) if (isFound(i)) foundIdx.push(i);
  const points = foundIdx.reduce((a, i) => a + (i % 3 === 0 ? 40 : 30), 0);
  const sel = Math.max(0, Math.min(99, ui.gossipSel == null ? 0 : ui.gossipSel));
  const rumors = RUMORS[LANG] || RUMORS.en;
  const rewards = ['song_lullaby', 'song_epona', 'song_saria', 'song_sun', 'song_time', 'song_storms', 'song_soaring', 'song_forest', 'song_fire', 'song_water', 'song_shadow', 'song_spirit'];
  const tabBtn = (id, label) => '<div class="tab ' + (tab === id ? 'on' : '') + '" data-tab="gossip:' + id + '">' + label + '</div>';
  let body;
  if (tab === 'quests') {
    const i = sel, found = isFound(i), pts = i % 3 === 0 ? 40 : 30;
    body = '<div class="rumor-card">' +
      '<div class="row sp"><div class="rumor-no">' + esc(tf('rumor_n', {n: String(i + 1).padStart(3, '0')})) + '</div><div class="rumor-pts">' + esc(tf('points_n', {n: pts})) + '</div></div>' +
      '<div class="rumor-art"><span>' + RUMOR_ICONS[i % RUMOR_ICONS.length] + '</span></div>' +
      '<div class="rumor-text">' + esc(rumors[i % rumors.length]) + '</div>' +
      '<div class="row sp" style="margin-top:12px">' +
        '<button class="btn dark" data-gossip-prev>' + t('prev') + '</button>' +
        '<button class="btn primary foundbtn' + (found ? ' done' : '') + '" data-gossip-found="' + i + '">' + (found ? t('found_done') : '📷 ' + t('found_btn')) + '</button>' +
        '<button class="btn dark" data-gossip-next>' + t('next') + '</button>' +
      '</div>' +
      '<div class="tiny" style="margin-top:8px">' + t('gossip_card_note') + '</div></div>' +
      '<div class="row sp" style="margin:8px 2px"><span class="pill gold">' + esc(tf('gossip_points', {n: points})) + '</span><span class="label">' + esc(tf('gossip_found_n', {n: foundIdx.length})) + '</span></div>';
  } else if (tab === 'all') {
    body = '<div class="card"><div class="row sp"><b>' + t('gossip_tab_all') + '</b><span class="pill gold">' + esc(tf('gossip_found_n', {n: foundIdx.length})) + '</span></div>' +
      '<div class="bitgrid gossip-grid" style="margin-top:10px">' + bits.map((b, i) => '<div class="bit ' + (isFound(i) ? 'on' : '') + '" data-gossip-pick="' + i + '" style="cursor:pointer" title="' + (i + 1) + '"></div>').join('') + '</div>' +
      '<div class="note" style="margin-top:8px">' + t('gossip_note') + (ep ? '' : t('no_flags')) + '</div>' +
      '<div class="tiny">' + esc(tf('knowledge_bits', {v: kn ? (kn.set + ' / ' + kn.bits) : '—'})) + '</div></div>';
  } else {
    body = '<div class="card"><div class="row sp"><b>' + t('tab_rewards') + '</b><span class="pill gold">' + esc(tf('gossip_points', {n: points})) + '</span></div>' +
      rewards.map((k, i) => '<div class="songrow"><span>' + esc(t(k)) + '</span><span class="label">' + (points >= (i + 1) * 300 ? t('unlocked') : '300 P') + '</span></div>').join('') + '</div>';
  }
  v.innerHTML = '<div class="tabs">' + tabBtn('quests', t('gossip_tab_cards')) + tabBtn('all', t('gossip_tab_all')) + tabBtn('rewards', t('tab_rewards')) + '</div>' + body;
  const setSel = n => { ui.gossipSel = ((n % 100) + 100) % 100; render(); };
  v.querySelectorAll('[data-gossip-prev]').forEach(b => b.addEventListener('click', () => setSel(sel - 1)));
  v.querySelectorAll('[data-gossip-next]').forEach(b => b.addEventListener('click', () => setSel(sel + 1)));
  v.querySelectorAll('[data-gossip-found]').forEach(b => b.addEventListener('click', () => {
    const i = +b.dataset.gossipFound; const arr = gossipLocal(); const k = arr.indexOf(i);
    if (k >= 0) arr.splice(k, 1); else arr.push(i);
    localStorage.setItem('zn_gossip_local', JSON.stringify(arr)); render();
  }));
  v.querySelectorAll('[data-gossip-pick]').forEach(b => b.addEventListener('click', () => { ui.gossipSel = +b.dataset.gossipPick; ui.gossip = 'quests'; render(); }));
}

const HALL_TIERS = [[90, 'bronze'], [60, 'silver'], [40, 'gold'], [20, 'master']];
function hallMedal(best) {
  if (best == null) return null;
  if (best <= 20) return 'master';
  if (best <= 40) return 'gold';
  if (best <= 60) return 'silver';
  if (best <= 90) return 'bronze';
  return null;
}
function viewHall(v) {
  if (!HALL_ENEMIES) ensureHall();
  const de = flagObj('defeated_enemy'); const bits = bitsOfHex(de ? de.hex : '').slice(0, 128);
  while (bits.length < 128) bits.push(0);
  const sc = (S && S.scores) || [];
  const def = bits.reduce((a, b) => a + b, 0);
  if (ui.hallSel != null) {
    const i = Math.max(0, Math.min(127, ui.hallSel));
    const found = !!bits[i];
    const foe = HALL_ENEMIES && HALL_ENEMIES.enemies && HALL_ENEMIES.enemies[i];
    const foeName = foe ? (LANG === 'zh' ? (foe.zh || foe.en) : foe.en) : tf('foe_n', {n: i + 1});
    const foeDesc = foe ? (LANG === 'zh' ? (foe.zh_desc || foe.en_desc || '') : (foe.en_desc || '')) : '';
    const foeImg = foe && foe.img ? foe.img : '/assets/zeldanotes/icons/owl.png';
    const best = sc.length ? Math.min.apply(null, sc.map(s => s.seconds)) : null;
    const medal = hallMedal(best);
    const tab = ui.hallTab === 'rankings' ? 'rankings' : 'records';
    let body;
    if (tab === 'records') {
      body = '<div class="card"><div class="row sp"><span class="label">' + t('best_time') + '</span><div class="big" style="font-size:34px">' + esc(best != null ? fmtRace(best) : t('no_time')) + '</div></div>' +
        HALL_TIERS.map(([th, key]) => {
          const earned = best != null && best <= th;
          return '<div class="tiercard' + (earned ? ' earned' : ' locked') + '"><div class="row sp"><span class="tiername">' + esc(t(key)) + '</span><span class="label">≤ ' + esc(fmtRace(th)) + '</span></div>' +
            '<div class="tiny">' + esc(earned ? t('earned') : t('keep_at_it')) + '</div></div>';
        }).join('') + '<div class="tiny" style="margin-top:8px">' + t('thresholds') + '</div></div>';
    } else {
      const sorted = sc.slice().sort((a, b) => a.seconds - b.seconds);
      body = '<div class="card"><b>' + t('tab_rankings') + '</b>' +
        (sorted.length ? sorted.map((s, idx) => '<div class="item"><span class="time">#' + (idx + 1) + '</span><span class="kind">' + esc(s.board) + '</span><b>' + esc(fmtRace(s.seconds)) + '</b>' + (s.nickname ? ' · ' + esc(s.nickname) : '') + '</div>').join('') : '<div class="note">' + t('ranking_empty') + '</div>') + '</div>';
    }
    v.innerHTML = '<button class="btn dark" data-hall-back>' + t('hall_back') + '</button>' +
      '<div class="card hallhero"><img class="hallicon' + (foe && foe.img ? ' mon' : '') + '" src="' + esc(foeImg) + '" alt="">' +
      '<div class="label">' + esc(tf('foe_n', {n: i + 1})) + '</div>' +
      '<div class="big">' + esc(foeName) + '</div>' +
      '<div style="margin-top:4px"><span class="medalbadge">' + esc(medal ? t(medal) : t('no_medal')) + '</span></div>' +
      '<div class="tiny" style="margin-top:6px">' + esc(found ? t('defeated_tag') : t('not_defeated_tag')) + '</div></div>' +
      (foeDesc ? '<div class="card"><div class="label">' + t('hall_about') + '</div><div class="note" style="margin-top:4px">' + esc(foeDesc) + '</div></div>' : '') +
      '<div class="tabs"><div class="tab ' + (tab === 'records' ? 'on' : '') + '" data-hall-tab="records">' + t('tab_records') + '</div><div class="tab ' + (tab === 'rankings' ? 'on' : '') + '" data-hall-tab="rankings">' + t('tab_rankings') + '</div></div>' + body;
    v.querySelector('[data-hall-back]').addEventListener('click', () => { ui.hallSel = null; render(); });
    v.querySelectorAll('[data-hall-tab]').forEach(b => b.addEventListener('click', () => { ui.hallTab = b.dataset.hallTab; render(); }));
    return;
  }
  const hallCells = bits.map((b, i) => {
    const foe = HALL_ENEMIES && HALL_ENEMIES.enemies && HALL_ENEMIES.enemies[i];
    const nm = foe ? (LANG === 'zh' ? (foe.zh || foe.en) : foe.en) : tf('foe_n', {n: i + 1});
    const im = foe && foe.img ? '<img src="' + esc(foe.img) + '" alt="" decoding="async">' : '';
    return '<button class="hallcell' + (b ? ' on' : '') + (foe && foe.img ? ' hasimg' : '') + '" data-enemy="' + i + '" title="' + esc(b ? nm : tf('foe_n', {n: i + 1})) + '">' + (im || '<span class="hmark">' + (b ? '✦' : '') + '</span>') + '<span class="hnum">' + (i + 1) + '</span></button>';
  }).join('');
  v.innerHTML = '<div class="card"><div class="row sp"><b>' + t('hall_title') + '</b><span class="pill gold">' + tf('defeated_n', {n: def}) + '</span></div>' +
    '<div class="hallgrid" style="margin-top:10px">' + hallCells + '</div>' +
    '<div class="note" style="margin-top:8px">' + t('enemy_pick') + '<br>' + t('hall_note') + '</div></div>' +
    '<div class="card"><b>' + t('scores_title') + '</b>' +
    (sc.length ? sc.slice().reverse().map(s => '<div class="item"><span class="time">' + esc(fmtT(s.ts)) + '</span><span class="kind">' + esc(s.board) + '</span><b>' + esc(fmtRace(s.seconds)) + '</b>' + (s.nickname ? ' · ' + esc(s.nickname) : '') + '</div>').join('') : '<div class="note">' + t('no_scores') + '</div>') +
    '<div class="tiny">' + t('thresholds') + '</div></div>';
  v.querySelectorAll('[data-enemy]').forEach(b => b.addEventListener('click', () => { ui.hallSel = +b.dataset.enemy; ui.hallTab = 'records'; render(); }));
}

function viewToday(v) {
  const tab = ui.today || 'timeline';
  const start = dayStart();
  let ev = ((S && S.events) || []).filter(e => e.ts >= start && e.kind !== 'map sync').slice(-200).reverse();
  if (!ev.length) ev = ((S && S.events) || []).filter(e => e.kind !== 'map sync').slice(-60).reverse();
  const counts = Object.entries((S && S.flags) || {}).filter(([k, o]) => o && typeof o.set === 'number');
  const hist = ((S && S.flags_history) || []).filter(x => x.ts >= start).slice(-50).reverse();
  const deltaHtml = d => Object.entries(d || {}).filter(([k, n]) => k !== 'timestamp' && n).map(([k, n]) => '<span class="pill gold">' + esc(groupName(k)) + ' +' + n + '</span>').join('');
  v.innerHTML = '<div class="tabs"><div class="tab ' + (tab === 'timeline' ? 'on' : '') + '" data-tab="today:timeline">' + t('tab_timeline') + '</div><div class="tab ' + (tab === 'data' ? 'on' : '') + '" data-tab="today:data">' + t('tab_data') + '</div></div>' +
    (tab === 'timeline'
      ? '<div class="card"><div class="label">' + esc(tf('today_note', {d: fmtD(start)})) + '</div>' +
        (ev.length ? ev.map(e => '<div class="item"><span class="time">' + esc(fmtT(e.ts)) + '</span><span class="kind">' + esc(eventKind(e)) + '</span>' + esc(eventText(e).slice(0, 200)) + '</div>').join('') : '<div class="note">' + t('no_events_today') + '</div>') + '</div>'
      : '<div class="card"><b>' + t('data_counts') + '</b>' +
        (counts.length ? counts.map(([k, o]) => '<div class="item"><span class="kind">' + esc(groupName(k)) + '</span><b>' + o.set + '</b> <span class="label">/ ' + o.bits + '</span></div>').join('') : '<div class="note">' + t('no_flags_yet') + '</div>') + '</div>' +
        '<div class="card"><b>' + t('data_changes') + '</b>' +
        (hist.length ? hist.map(h => '<div class="item"><span class="time">' + esc(fmtT(h.ts)) + '</span>' + (h.deltas ? deltaHtml(h.deltas) : esc(JSON.stringify(h.counts || {}).slice(0, 200))) + '</div>').join('') : '<div class="note">' + t('none2') + '</div>') + '</div>');
}

function viewHistory(v) {
  const evs = ((S && S.events) || []).filter(e => e.kind !== 'map sync');
  const hist = (S && S.flags_history) || [];
  const days = {};
  for (const e of evs) { const k = dayKey(e.ts); (days[k] = days[k] || {ev: [], h: []}).ev.push(e); }
  for (const h of hist) { const k = dayKey(h.ts); (days[k] = days[k] || {ev: [], h: []}).h.push(h); }
  const keys = Object.keys(days).sort().reverse();
  v.innerHTML = '<div class="card"><b>' + t('history_title') + '</b><div class="note">' + t('history_note') + '</div></div>' +
    (keys.length ? keys.map(k => {
      const d = days[k]; const first = (d.ev[0] || d.h[0] || {}).ts || 0;
      const gains = {}; for (const h of d.h) if (h.deltas) for (const kk in h.deltas) gains[kk] = (gains[kk] || 0) + h.deltas[kk];
      const gr = Object.keys(gains).filter(x => x !== 'timestamp' && gains[x]).map(kk => '<span class="pill gold">' + esc(groupName(kk)) + ' +' + gains[kk] + '</span>').join('');
      const evsHtml = d.ev.slice(-5).reverse().map(e => '<div class="item"><span class="time">' + esc(fmtT(e.ts)) + '</span><span class="kind">' + esc(eventKind(e)) + '</span>' + esc(eventText(e).slice(0, 100)) + '</div>').join('');
      return '<div class="card"><div class="row sp"><b>' + esc(fmtDay(first)) + '</b><span class="label">' + esc(tf('history_events', {n: d.ev.length})) + '</span></div>' +
        (gr ? '<div class="label" style="margin-top:8px">' + t('history_gains') + '</div><div>' + gr + '</div>' : '') + evsHtml + '</div>';
    }).join('') : '<div class="card"><div class="note">' + t('history_empty') + '</div></div>');
}

function viewPlayData(v) {
  const dist = trailDistance();
  const coll = [['gold_skulltula', 100, t('unit_skull')], ['heart_pieces', 36, t('unit_heart')], ['treasure_box', 184, t('unit_chest')], ['defeated_enemy', 79, t('unit_enemies')]];
  const medals = [
    [t('md_citizen'), '🏆', completionPct(), t('unit_completion'), [[1, t('bronze')], [25, t('silver')], [50, t('gold')], [80, t('master')]]],
    [t('md_monsters'), '⚔️', flagSet('defeated_enemy'), t('unit_enemies'), [[1, t('bronze')], [10, t('silver')], [30, t('gold')], [60, t('master')]]],
    [t('md_skull'), '🕷️', flagSet('gold_skulltula'), t('unit_skull'), [[1, t('bronze')], [10, t('silver')], [30, t('gold')], [50, t('master')]]],
    [t('md_heart'), '❤️', flagSet('heart_pieces'), t('unit_heart'), [[1, t('bronze')], [5, t('silver')], [15, t('gold')], [30, t('master')]]],
    [t('md_treasure'), '🎁', flagSet('treasure_box'), t('unit_chest'), [[1, t('bronze')], [10, t('silver')], [50, t('gold')], [100, t('master')]]],
    [t('md_dist'), '🥾', Math.round(dist), t('unit_dist'), [[50, t('bronze')], [300, t('silver')], [1000, t('gold')], [3000, t('master')]]],
  ];
  v.innerHTML = '<div class="card" style="text-align:center"><div style="font-size:46px">🧝</div><div class="big">' + esc(t('player')) + '</div><div class="label">' + esc(tf('profile_line', {n: S ? S.logins : 0})) + '</div>' +
    '<div class="grid2" style="margin-top:10px"><div class="stat"><b>' + esc(fmtDuration(S ? S.play_seconds : 0)) + '</b><span>' + t('playtime') + '</span></div>' +
    '<div class="stat"><b>' + (S ? S.sessions : 0) + '</b><span>' + t('sessions') + '</span></div></div></div>' +
    '<div class="grid2">' + medals.map(([nm, ic, val, unit, tiers]) => {
      const max = tiers[tiers.length - 1][0];
      return '<div class="medal"><div class="mi">' + ic + '</div><div class="mn">' + esc(nm) + '</div><div class="mt">' + esc(tierName(val, tiers)) + '</div>' +
        '<div class="label">' + val + ' ' + esc(unit) + '</div><div class="bar gold"><i style="width:' + Math.round(clamp01(val / max) * 100) + '%"></i></div>' +
        '<div class="tiny">' + tiers.map(([th, n]) => n + ' ' + th).join(' · ') + '</div></div>';
    }).join('') + '</div>' +
    '<div class="card"><b>' + t('collection_title') + '</b>' +
    coll.map(([k, tot, nm]) => '<details style="margin-top:8px"><summary class="row sp"><span>' + esc(nm) + '</span><span class="label">' + esc(tf('collected_of', {s: Math.min(tot, flagSet(k)), t: tot})) + '</span></summary>' + collectionGrid(k, tot) + '</details>').join('') + '</div>' +
    '<div class="card"><div class="row sp"><span>' + t('rupees') + '</span><b>💎 ' + (flagSet('rupee') || 0) + '</b></div><div class="tiny">' + t('rupees_note') + '</div></div>';
}

function viewGlobal(v) {
  const rows = [[t('g_enemies'), flagSet('defeated_enemy')], [t('g_skull'), flagSet('gold_skulltula')],
    [t('g_heart'), flagSet('heart_pieces')], [t('g_chest'), flagSet('treasure_box')], [t('g_dist'), Math.round(trailDistance())]];
  const mx = Math.max(1, ...rows.map(r => r[1]));
  v.innerHTML = '<div class="card"><b>' + t('global_title') + '</b><div class="note">' + t('global_note') + '</div></div>' +
    rows.map(([nm, val]) => '<div class="card"><div class="row sp"><span>' + esc(nm) + '</span><b>' + val + '</b></div><div class="bar"><i style="width:' + Math.round(val / mx * 100) + '%"></i></div></div>').join('') +
    '<div class="card"><div class="label">' + t('known_for') + '</div><div>' + t('local_stats') + '</div></div>';
}

function viewPhoto(v) {
  const photos = (S && S.photos) || []; const ups = (S && S.uploads) || [];
  v.innerHTML = '<div class="card"><div class="row sp"><b>' + t('photo_title') + '</b><span class="label">' + tf('photos_n', {n: photos.length}) + '</span></div>' +
    '<div class="note">' + t('photo_note') + '</div>' +
    '<label class="btn primary" style="margin-top:8px;display:inline-block">' + t('add_photos') + '<input type="file" id="photoFile" accept="image/*" multiple></label></div>' +
    (photos.length ? '<div class="grid2">' + photos.slice().reverse().map(p => '<div class="card" style="padding:8px"><img class="thumb" loading="lazy" src="/api/photos/' + encodeURIComponent(p.id) + '"><div class="label" style="margin-top:4px">' + esc(p.name) + ' · ' + p.size + ' B</div></div>').join('') + '</div>' : '') +
    (ups.length ? '<div class="card"><b>' + t('game_uploads') + '</b>' + ups.slice().reverse().map(u => '<div class="item">' + esc(u.kind) + ' · ' + u.size + ' B · ' + esc(u.id.slice(0, 12)) + '…</div>').join('') + '</div>' : '');
  const inp = $('#photoFile');
  if (inp) inp.addEventListener('change', async () => {
    for (const f of inp.files) await fetch('/api/photos?name=' + encodeURIComponent(f.name), {method: 'POST', body: await f.arrayBuffer()});
    await refresh(); render();
  });
}

function threadVisited() {
  const set = new Set(Object.keys((S && S.stages) || {}));
  for (const x of ((S && S.stage_log) || [])) set.add(x);
  for (const e of ((S && S.events) || [])) {
    if (e.kind === 'map sync') { const mm = String(e.text || '').match(/^stage (\S+) zone/); if (mm && mm[1] && mm[1] !== 'LoadSaveData' && mm[1] !== 'zone') set.add(mm[1]); }
  }
  return set;
}
function viewThreads(v) {
  const stages = Array.from(threadVisited()).sort();
  const allKeys = Object.keys(STAGE_ZH);
  const hit = k => { const kk = k.toLowerCase(); return stages.some(x => { const b = x.replace(/_(Child|Adult).*$/i, '').toLowerCase(); return b === kk || b.startsWith(kk) || kk.startsWith(b); }); };
  const visitedN = allKeys.filter(hit).length;
  const chapters = [[t('ch_kokiri'), ['KokiriForest']], [t('ch_deku'), ['DekuTree', 'InsideDekuTree']], [t('ch_market'), ['HyruleMarket', 'Market']],
    [t('ch_dodongo'), ['Dodongo', 'DodongosCavern']], [t('ch_jabu'), ['JabuJabu']], [t('ch_time'), ['TimeTemple', 'TempleOfTime']],
    [t('ch_forest'), ['ForestTemple']], [t('ch_fire'), ['FireTemple']], [t('ch_water'), ['WaterTemple']],
    [t('ch_shadow'), ['ShadowTemple']], [t('ch_spirit'), ['SpiritTemple']], [t('ch_ganon'), ['GanonCastle', 'InsideGanon', 'InsideGanonCastle']],
    [t('ch_kakariko'), ['Kakariko']], [t('ch_graveyard'), ['Graveyard']], [t('ch_goron'), ['GoronCity', 'DeathMountain', 'DeathMountainTrail']],
    [t('ch_zora'), ['ZoraRiver', 'ZoraDomain']], [t('ch_lake'), ['LakeHylia']], [t('ch_gerudo'), ['GerudoValley', 'GerudoFortress', 'DesertColossus', 'GerudoTrainingGround']],
    [t('ch_lost'), ['LostWoods']], [t('ch_well'), ['BottomOfTheWell', 'DrainWell']], [t('ch_ice'), ['IceCavern']]];
  const has = pref => stages.some(x => pref.some(p => x.toLowerCase().includes(p.toLowerCase())));
  v.innerHTML = '<div class="card"><b>' + t('threads_title') + '</b><div class="note">' + t('threads_note') + '</div>' +
    '<div class="grid2" style="margin-top:10px">' + chapters.map(([n, p]) => '<div class="medal" style="border-color:' + (has(p) ? '#3f8f6c' : '#263446') + '"><div class="mn">' + esc(n) + '</div><div class="tiny">' + (has(p) ? t('visited') : t('not_visited')) + '</div></div>').join('') + '</div></div>' +
    '<div class="card"><div class="row sp"><b>' + t('areas') + '</b><span class="label">' + visitedN + ' / ' + allKeys.length + '</span></div>' +
    '<div class="grid2" style="margin-top:8px">' + allKeys.map(k => '<div class="medal" style="border-color:' + (hit(k) ? '#3f8f6c' : '#263446') + '"><div class="mn">' + esc(stageName(k)) + '</div><div class="tiny">' + (hit(k) ? t('visited') : t('not_visited')) + '</div></div>').join('') + '</div></div>' +
    '<div class="card"><b>' + tf('visited_stages', {n: stages.length}) + '</b>' + (stages.length ? stages.map(x => '<span class="pill">' + esc(stageName(x)) + '</span>').join('') : '<div class="note">' + t('none') + '</div>') + '</div>';
}

function viewAmiibo(v) {
  v.innerHTML = '<div class="card"><b>amiibo</b><div class="note">' + t('amiibo_note') + '</div>' +
    '<div class="note">' + t('amiibo_note2') + '</div></div>';
}

function viewSettings(v) {
  v.innerHTML = '<div class="card"><b>' + t('settings_title') + '</b><div class="note">' + t('settings_note') + '</div>' +
    '<div class="orn"><span>' + t('language') + '</span></div>' +
    '<div class="tabs"><div class="tab ' + (LANG === 'zh' ? 'on' : '') + '" data-lang="zh">' + t('lang_zh') + '</div>' +
    '<div class="tab ' + (LANG === 'en' ? 'on' : '') + '" data-lang="en">' + t('lang_en') + '</div></div>' +
    '<div class="note">' + t('lang_note') + '</div></div>' +
    '<div class="card"><b>' + t('about') + '</b><div class="note">' + t('about_text') + '</div>' +
    '<div class="tiny">' + esc(tf('banner_note', {l: LANG === 'zh' ? t('lang_zh') : t('lang_en')})) + '</div></div>' +
    '<div class="card"><a class="btn dark" href="/api/full" download="nx2-zeldanotes-data.json">' + t('export_data') + '</a></div>';
  v.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => {
    LANG = b.dataset.lang; localStorage.setItem('zn_lang', LANG); render();
  }));
}

/* ---------------------------------------------------------------- Play Ocarina */
const NOTES = [['A', 523.25], ['C▽', 587.33], ['C◁', 659.25], ['C▷', 783.99], ['C△', 880.00]];
const SONGS = [
  ['song_lullaby', ['A', 'C▽', 'A', 'C▽', 'A', 'C▷', 'C▷']],
  ['song_epona', ['C△', 'A', 'C◁', 'C△', 'A', 'C◁']],
  ['song_saria', ['C▽', 'C▷', 'A', 'C▽', 'C▷', 'A']],
  ['song_sun', ['C▷', 'C▽', 'C△', 'C▷', 'C▽', 'C△']],
  ['song_time', ['C▷', 'A', 'C▽', 'C▷', 'A', 'C▽']],
  ['song_storms', ['A', 'C▽', 'C△', 'A', 'C▽', 'C△']],
  ['song_soaring', ['C▽', 'C◁', 'C△', 'C▽', 'C◁', 'C△']],
  ['song_forest', ['A', 'C△', 'C◁', 'C▷', 'C◁', 'C△']],
  ['song_fire', ['C▽', 'A', 'C▽', 'A', 'C▷', 'C◁', 'C▷', 'C◁']],
  ['song_water', ['A', 'C▽', 'C▷', 'C▷', 'C◁']],
  ['song_shadow', ['C◁', 'C▷', 'C▷', 'A', 'C▽', 'A', 'C▽']],
  ['song_spirit', ['A', 'C▽', 'A', 'C▷', 'C▽', 'C▷']],
  ['song_light', ['C▷', 'C△', 'C△', 'C◁', 'C▷', 'C△']],
];
let audioCtx = null;
function tone(freq) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = 'sine'; o.frequency.value = freq; g.gain.value = 0.12;
    o.connect(g); g.connect(audioCtx.destination); o.start();
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.45);
    o.stop(audioCtx.currentTime + 0.5);
  } catch (e) {}
}
function viewOcarina(v) {
  const tab = ui.ocarina || 'play';
  const collected = flagSet('ocarina_score');
  v.innerHTML = '<div class="tabs"><div class="tab ' + (tab === 'play' ? 'on' : '') + '" data-tab="ocarina:play">' + t('tab_play') + '</div><div class="tab ' + (tab === 'scores' ? 'on' : '') + '" data-tab="ocarina:scores">' + t('tab_scores') + '</div></div>' +
    (tab === 'play'
      ? '<div class="card"><div class="row sp"><b>' + t('ocarina_title') + '</b><span class="label">' + (ocarina.guided ? esc(tf('guided', {n: t(ocarina.guided[0])})) : t('free_play')) + '</span></div>' +
        '<div class="note" id="ocTarget">' + (ocarina.guided ? esc(tf('target', {seq: ocarina.guided[1].map((n, i) => (i === ocarina.progress ? '【' + n + '】' : n)).join(' ')})) : t('oc_hint')) + '</div>' +
        '<div class="note-pad">' + NOTES.map(([n], i) => '<div class="note-btn" data-note="' + i + '">' + n + '</div>').join('') + '</div>' +
        '<div class="tiny" id="ocHint" style="margin-top:8px"></div></div>'
      : '<div class="card"><div class="row sp"><b>' + t('tab_scores') + '</b><span class="pill gold">' + tf('scores_collected', {n: collected}) + '</span></div>' +
        SONGS.map((s, i) => '<div class="songrow"><span>' + esc(t(s[0])) + '</span><span class="btn dark" data-song="' + i + '">' + t('guided_btn') + '</span></div>').join('') + '</div>');
  v.querySelectorAll('.note-btn').forEach(b => b.addEventListener('click', () => {
    const i = +b.dataset.note, n = NOTES[i][0]; tone(NOTES[i][1]);
    b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 180);
    if (ocarina.guided) {
      const seq = ocarina.guided[1];
      if (n === seq[ocarina.progress]) {
        ocarina.progress++;
        if (ocarina.progress >= seq.length) { $('#ocHint').textContent = tf('hint_done', {n: t(ocarina.guided[0])}); ocarina.progress = 0; }
        else $('#ocHint').textContent = tf('hint_progress', {p: ocarina.progress, n: seq.length});
      } else { if (ocarina.progress > 0) $('#ocHint').textContent = t('hint_again'); ocarina.progress = 0; }
      if ($('#ocTarget')) $('#ocTarget').textContent = tf('target', {seq: seq.map((x, i) => (i === ocarina.progress ? '【' + x + '】' : x)).join(' ')});
    }
  }));
  v.querySelectorAll('[data-song]').forEach(b => b.addEventListener('click', () => {
    const s = SONGS[+b.dataset.song]; ocarina.guided = s; ocarina.progress = 0; ui.ocarina = 'play'; render();
  }));
}

/* ---------------------------------------------------------------- Quiz */
const QUIZ = [
  {en: ["What is the name of Link's fairy?", ['Navi', 'Tatl', 'Ciela', 'Fi']], zh: ['林克的妖精叫什么名字？', ['娜薇', '泰特尔', '希雅拉', '珐伊']]},
  {en: ["Who is the Great Deku Tree's child?", ['Mido', 'Link', 'Saria', 'Skull Kid']], zh: ['谁是德库树的孩子？', ['米多', '林克', '萨莉亚', '骷髅小子']]},
  {en: ['Who gives Link the Ocarina of Time?', ['Zelda', 'Saria', 'Impa', 'Rauru']], zh: ['谁把时之笛交给了林克？', ['塞尔达', '萨莉亚', '英帕', '拉乌鲁']]},
  {en: ['What is the name of the desert temple?', ['Spirit Temple', 'Shadow Temple', 'Fire Temple', 'Water Temple']], zh: ['沙漠中的神殿叫什么？', ['魂之神殿', '暗影神殿', '火之神殿', '水之神殿']]},
  {en: ['Which instrument does Link play?', ['Ocarina', 'Flute', 'Harp', 'Lyre']], zh: ['林克演奏的乐器是什么？', ['陶笛', '长笛', '竖琴', '里拉琴']]},
  {en: ['Who is the King of Evil?', ['Ganondorf', 'Vaati', 'Zant', 'Ghirahim']], zh: ['谁是邪恶之王？', ['盖侬多夫', '瓦提', '赞特', '吉拉希姆']]},
  {en: ['Which song warps Link to the Temple of Time?', ['Prelude of Light', 'Bolero of Fire', 'Requiem of Spirit', 'Minuet of Forest']], zh: ['哪首曲子能把林克传送到时之神殿？', ['光之前奏曲', '火之波莱罗', '魂之安魂曲', '森林小步舞曲']]},
  {en: ["What is the name of Link's horse?", ['Epona', 'Malon', 'Talon', 'Ingo']], zh: ['林克的马叫什么名字？', ['艾波娜', '玛隆', '塔隆', '英戈']]},
  {en: ['Who is the leader of the Gerudo?', ['Ganondorf', 'Nabooru', 'Twinrova', 'Koume']], zh: ['格鲁德人的首领是谁？', ['盖侬多夫', '娜波露', '双生魔女', '寇梅']]},
  {en: ['How many Spiritual Stones are there?', ['Three', 'Four', 'Five', 'Six']], zh: ['一共有多少颗精神石？', ['三颗', '四颗', '五颗', '六颗']]},
  {en: ['What does the Lens of Truth reveal?', ['Hidden things', 'Treasure', 'Enemies', 'The way to Hyrule']], zh: ['真实之镜能照出什么？', ['隐藏的事物', '宝藏', '敌人', '通往海拉鲁的路']]},
  {en: ['Who is the Sage of Forest?', ['Saria', 'Ruto', 'Darunia', 'Impa']], zh: ['森林的贤者是谁？', ['萨莉亚', '露托', '达鲁尼亚', '英帕']]},
  {en: ['Who is the Sage of Fire?', ['Darunia', 'Rauru', 'Nabooru', 'Ruto']], zh: ['火的贤者是谁？', ['达鲁尼亚', '拉乌鲁', '娜波露', '露托']]},
  {en: ['Who is the Sage of Water?', ['Ruto', 'Saria', 'Impa', 'Nabooru']], zh: ['水的贤者是谁？', ['露托', '萨莉亚', '英帕', '娜波露']]},
  {en: ['Who is the Sage of Shadow?', ['Impa', 'Nabooru', 'Rauru', 'Darunia']], zh: ['暗影的贤者是谁？', ['英帕', '娜波露', '拉乌鲁', '达鲁尼亚']]},
  {en: ['Which race lives in Death Mountain?', ['Gorons', 'Zoras', 'Gerudo', 'Kokiri']], zh: ['哪个种族住在死亡之山？', ['哥隆人', '卓拉人', '格鲁德人', '科基里人']]},
  {en: ["Which race lives in Zora's Domain?", ['Zoras', 'Gorons', 'Kokiri', 'Gerudo']], zh: ['哪个种族住在卓拉领域？', ['卓拉人', '哥隆人', '科基里人', '格鲁德人']]},
  {en: ['What does a Gold Skulltula leave when defeated?', ['A token', 'A heart', 'A rupee', 'A key']], zh: ['击败金色骷髅蜘蛛后会留下什么？', ['一个凭证', '一颗心', '一枚卢比', '一把钥匙']]},
  {en: ['Which dungeon is inside the Great Deku Tree?', ['Inside the Deku Tree', "Dodongo's Cavern", "Jabu-Jabu's Belly", 'Forest Temple']], zh: ['德库树内部的迷宫叫什么？', ['德库树内部', '多冬哥洞窟', '贾布贾布腹中', '森林神殿']]},
  {en: ['Who is the Sage of Spirit?', ['Nabooru', 'Ruto', 'Saria', 'Impa']], zh: ['魂的贤者是谁？', ['娜波露', '露托', '萨莉亚', '英帕']]},
  {en: ['Who gives Link the Fairy Ocarina?', ['Saria', 'Zelda', 'Navi', 'Impa']], zh: ['谁把妖精之笛交给了林克？', ['萨莉亚', '塞尔达', '娜薇', '英帕']]},
  {en: ['What is the name of the horse ranch?', ['Lon Lon Ranch', 'Romani Ranch', 'Malo Mart', 'Kakariko Ranch']], zh: ['牧场叫什么名字？', ['隆隆牧场', '罗玛尼牧场', '玛洛超市', '卡卡利科牧场']]},
  {en: ["Which song summons Epona?", ["Epona's Song", "Zelda's Lullaby", "Saria's Song", "Song of Storms"]], zh: ['哪首曲子能唤来艾波娜？', ['艾波娜之歌', '塞尔达摇篮曲', '萨莉亚之歌', '风暴之歌']]},
  {en: ['Which song makes it rain?', ['Song of Storms', "Sun's Song", 'Song of Time', 'Song of Soaring']], zh: ['哪首曲子能呼风唤雨？', ['风暴之歌', '太阳之歌', '时之歌', '飞翔之歌']]},
  {en: ['How many Heart Pieces make a full Heart Container?', ['Four', 'Two', 'Three', 'Five']], zh: ['多少个心之碎片能合成一个完整的心之容器？', ['四个', '两个', '三个', '五个']]},
  {en: ['Which boss is inside the Great Deku Tree?', ['Gohma', 'King Dodongo', 'Barinade', 'Volvagia']], zh: ['德库树里的首领是谁？', ['哥玛', '多冬哥王', '巴里纳德', '瓦尔巴吉亚']]},
  {en: ["Which boss is inside Dodongo's Cavern?", ['King Dodongo', 'Gohma', 'Barinade', 'Morpha']], zh: ['多冬哥洞窟里的首领是谁？', ['多冬哥王', '哥玛', '巴里纳德', '莫尔法']]},
  {en: ["Which boss is inside Jabu-Jabu's Belly?", ['Barinade', 'King Dodongo', 'Bongo Bongo', 'Twinrova']], zh: ['贾布贾布腹中的首领是谁？', ['巴里纳德', '多冬哥王', '邦戈邦戈', '双生魔女']]},
  {en: ['Which boss is inside the Forest Temple?', ['Phantom Ganon', 'Volvagia', 'Morpha', 'Bongo Bongo']], zh: ['森林神殿的首领是谁？', ['幻影盖侬', '瓦尔巴吉亚', '莫尔法', '邦戈邦戈']]},
  {en: ['Which boss is inside the Fire Temple?', ['Volvagia', 'Phantom Ganon', 'Morpha', 'Twinrova']], zh: ['火之神殿的首领是谁？', ['瓦尔巴吉亚', '幻影盖侬', '莫尔法', '双生魔女']]},
  {en: ['Which boss is inside the Water Temple?', ['Morpha', 'Bongo Bongo', 'Volvagia', 'Gohma']], zh: ['水之神殿的首领是谁？', ['莫尔法', '邦戈邦戈', '瓦尔巴吉亚', '哥玛']]},
  {en: ['Which boss is inside the Shadow Temple?', ['Bongo Bongo', 'Twinrova', 'Morpha', 'King Dodongo']], zh: ['暗影神殿的首领是谁？', ['邦戈邦戈', '双生魔女', '莫尔法', '多冬哥王']]},
  {en: ['Which boss is inside the Spirit Temple?', ['Twinrova', 'Bongo Bongo', 'Phantom Ganon', 'Volvagia']], zh: ['魂之神殿的首领是谁？', ['双生魔女', '邦戈邦戈', '幻影盖侬', '瓦尔巴吉亚']]},
  {en: ['What is the name of the legendary sword?', ['Master Sword', "Biggoron's Sword", 'Kokiri Sword', 'Giant Knife']], zh: ['传说中的那把剑叫什么？', ['大师之剑', '大剑哥隆之剑', '科基里之剑', '巨人小刀']]},
  {en: ['Which item lets Link walk on the bottom of water?', ['Iron Boots', 'Zora Tunic', 'Hookshot', 'Pegasus Boots']], zh: ['哪件道具能让林克沉到水底行走？', ['铁靴', '卓拉上衣', '钩爪', '飞马靴']]},
  {en: ['Which item lets Link breathe underwater?', ['Zora Tunic', 'Goron Tunic', 'Iron Boots', 'Lens of Truth']], zh: ['哪件道具能让林克在水下呼吸？', ['卓拉上衣', '哥隆上衣', '铁靴', '真实之镜']]},
  {en: ['Which item is needed to enter the Fire Temple?', ['Goron Tunic', 'Zora Tunic', 'Iron Boots', 'Hover Boots']], zh: ['进入火之神殿需要哪件道具？', ['哥隆上衣', '卓拉上衣', '铁靴', '悬浮靴']]},
  {en: ['What is the name of the final boss?', ['Ganon', 'Vaati', 'Zant', 'Demise']], zh: ['最终首领是谁？', ['盖侬', '瓦提', '赞特', '戴密斯']]},
  {en: ['Which warp song leads to the Fire Temple?', ['Bolero of Fire', 'Minuet of Forest', 'Serenade of Water', 'Nocturne of Shadow']], zh: ['哪首传送曲通往火之神殿？', ['火之波莱罗', '森林小步舞曲', '水之小夜曲', '暗影夜曲']]},
  {en: ['Who is the Sage of Light?', ['Rauru', 'Saria', 'Nabooru', 'Ruto']], zh: ['光的贤者是谁？', ['拉乌鲁', '萨莉亚', '娜波露', '露托']]},
];
const QUIZ_LEVELS = [['lv_egg', 20], ['lv_cucco', 30], ['lv_cojiro', 40]];

function stopQuizTimers() { clearInterval(quizTimer); clearTimeout(quizNext); quizTimer = quizNext = null; }
function viewQuiz(v) {
  if (!quiz) quiz = {state: 'select', level: 0, idx: 0, streak: 0, best: +(localStorage.getItem('zn_quiz_best') || 0), qs: [], time: 15, sel: -1};
  if (quiz.state === 'select') {
    v.innerHTML = '<div class="card"><b>' + t('quiz_title') + '</b><div class="note">' + esc(tf('quiz_note', {n: quiz.best})) + '</div></div>' +
      QUIZ_LEVELS.map(([k, c], i) => '<div class="card"><div class="row sp"><b>' + t(k) + '</b><span class="pill">' + c + '</span></div>' +
        '<div class="tiny">' + esc(tf('best_streak', {n: quiz.best})) + '</div><div style="margin-top:8px"><span class="btn primary" data-level="' + i + '">' + t('start') + '</span></div></div>').join('');
    v.querySelectorAll('[data-level]').forEach(b => b.addEventListener('click', () => startQuiz(+b.dataset.level)));
  } else if (quiz.state === 'countdown') {
    v.innerHTML = '<div class="card" style="text-align:center"><div class="big">' + quiz.cd + '</div><div class="label">' + t('prepare') + '</div></div>';
  } else if (quiz.state === 'question') {
    const q = quiz.qs[quiz.idx];
    v.innerHTML = '<div class="card"><div class="row sp"><span>' + esc(tf('question_n', {i: quiz.idx + 1, n: quiz.qs.length})) + '</span><span class="pill gold">' + esc(tf('streak_n', {n: quiz.streak})) + '</span></div>' +
      '<div class="big" style="font-size:18px;margin:10px 0;color:var(--cream)">' + esc(q[0]) + '</div><div class="bigring">' + quiz.time + '</div>' +
      q[1].map((o, i) => '<button class="qopt" data-opt="' + i + '">' + esc(o) + '</button>').join('') + '</div>';
    v.querySelectorAll('[data-opt]').forEach(b => b.addEventListener('click', () => answerQuiz(+b.dataset.opt)));
  } else if (quiz.state === 'feedback') {
    v.innerHTML = '<div class="card"><div class="big">' + (quiz.sel === 0 ? t('correct') : t('wrong')) + '</div><div class="label">' + esc(tf('streak_n', {n: quiz.streak})) + '</div></div>';
  } else if (quiz.state === 'done') {
    v.innerHTML = '<div class="card" style="text-align:center"><div class="big">' + t('result') + '</div><div class="label">' + esc(tf('result_line', {n: quiz.streak, b: quiz.best})) + '</div>' +
      '<div style="margin-top:10px"><span class="btn primary" id="quizAgain">' + t('again') + '</span></div></div>';
    $('#quizAgain').addEventListener('click', () => { quiz = null; render(); });
  }
}
function startQuiz(level) {
  const bank = QUIZ.slice().sort(() => Math.random() - 0.5);
  const n = QUIZ_LEVELS[level][1];
  quiz = {state: 'countdown', level, idx: 0, streak: 0, best: quiz ? quiz.best : 0, qs: Array.from({length: n}, (_, i) => bank[i % bank.length]), sel: -1, cd: 3, time: 15};
  render();
  const tick = () => { if (!quiz || quiz.state !== 'countdown') return; quiz.cd--; if (quiz.cd <= 0) askQuiz(); else { render(); quizNext = setTimeout(tick, 600); } };
  quizNext = setTimeout(tick, 600);
}
function askQuiz() {
  const item = quiz.qs[quiz.idx];
  const qq = item[LANG] || item.en;
  const idxs = qq[1].map((_, i) => i).sort(() => Math.random() - 0.5);
  quiz.qs[quiz.idx] = [qq[0], idxs.map(i => qq[1][i])];
  quiz.right = idxs.indexOf(0);
  quiz.state = 'question'; quiz.time = 15; quiz.sel = -1; render();
  clearInterval(quizTimer);
  quizTimer = setInterval(() => {
    if (!quiz || quiz.state !== 'question') return;
    quiz.time--;
    if (quiz.time <= 0) { clearInterval(quizTimer); answerQuiz(-1); }
    else { const el = document.querySelector('.bigring'); if (el) el.textContent = quiz.time; }
  }, 1000);
}
function answerQuiz(i) {
  clearInterval(quizTimer);
  if (!quiz || quiz.state !== 'question') return;
  if (i === quiz.right) quiz.streak++; else quiz.streak = 0;
  quiz.sel = i === quiz.right ? 0 : 1; quiz.state = 'feedback'; render();
  quizNext = setTimeout(() => {
    if (!quiz) return;
    quiz.idx++;
    if (quiz.idx >= quiz.qs.length) {
      quiz.state = 'done';
      if (quiz.streak > quiz.best) { quiz.best = quiz.streak; localStorage.setItem('zn_quiz_best', quiz.best); }
      render();
    } else askQuiz();
  }, 800);
}

/* ------------------------------------------------------------------ router */
const PAGE_ICON = {map: 'map', gossip: 'quest', hall: 'owl', today: 'today', playdata: 'profile', global: 'global', photo: 'album', threads: 'threads', amiibo: 'amiibo', ocarina: 'ocarina', quiz: 'quiz'};
function render() {
  const v = $('#view'); if (!v) return;
  mapViewState = null;
  document.body.dataset.route = route;
  document.body.classList.toggle('map-sheet-open', route === 'map' && !!ui.overallOpen);
  document.documentElement.lang = LANG === 'zh' ? 'zh-CN' : 'en';
  document.title = 'ZELDA NOTES · ' + (LANG === 'zh' ? '时之笛' : 'Ocarina of Time');
  $('#pageTitle').textContent = route === 'home' ? t('titles') : t('tile_' + route);
  const bl = $('#backLabel'); if (bl) bl.textContent = t('back');
  const fn = {home: viewHome, map: viewMap, gossip: viewGossip, hall: viewHall, today: viewToday, playdata: viewPlayData,
    global: viewGlobal, photo: viewPhoto, threads: viewThreads, amiibo: viewAmiibo, ocarina: viewOcarina, quiz: viewQuiz,
    history: viewHistory, settings: viewSettings}[route] || viewHome;
  fn(v);
  if (route !== 'home' && PAGE_ICON[route]) v.insertAdjacentHTML('afterbegin', '<img class="view-icon" src="/assets/zeldanotes/icons/' + PAGE_ICON[route] + '.png" alt="">');
  if (route !== 'home') markSeen(route);
}

let currentRoute = route;
let bootPainted = false;
function parseRoute() {
  const h = location.hash.replace(/^#\/?/, '');
  const parts = h.split('?');
  if (parts[0] === 'map') {
    if (/live/.test(parts[1] || '')) ui.mapview = 'live';
    else if (/atlas/.test(parts[1] || '')) ui.mapview = 'atlas';
    else if (/world/.test(parts[1] || '')) ui.mapview = 'world';
    else ui.mapview = 'world';
  }
  return parts[0] || 'home';
}
window.addEventListener('hashchange', () => {
  stopQuizTimers();
  const old = route; route = parseRoute();
  if (route !== 'quiz' && old === 'quiz') quiz = null;
  if (route === 'map' && old !== 'map') { ui.mapview = 'world'; ui.atlasPlace = null; ui.atlasMap = null; ui.atlasSel = null; ui.worldSel = null; ui.overallOpen = false; ui.atlasFilters = null; }
  render();
});

document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]');
  if (g) { location.hash = '#/' + g.dataset.go; return; }
  const tb = e.target.closest('[data-tab]');
  if (tb) { const a = tb.dataset.tab.split(':'); ui[a[0]] = a[1]; render(); }
});

function tickMap() {
  const st = mapViewState; if (!st) return;
  const m = (S && S.map) || {};
  if ((m.stage_id || '') !== (st.stage || '')) { render(); return; }
  const fr = m.player_front || []; const deg = Math.atan2(fr[0] || 0, fr[2] || 0) * 180 / Math.PI;
  if (st.kind === 'atlas') {
    const c = $('#atlasCanvas'); if (!c) return;
    const autoN = flagBitItems().size;
    if (st.autoN == null) st.autoN = autoN;
    else if (autoN !== st.autoN) { render(); return; }
    const live = computeLiveInfo(null);
    const match = !!(live && live.place.id === st.placeId && live.mapId === st.mapId);
    if (match) {
      drawAtlas(c, st.items, st.done, st.selId, st.placeLabel, st.hasBg);
      drawLiveOverlay(c, live.trailFrac, live.curFrac, live.deg, ui.mapTrail !== false, false);
      st.liveDrawn = true;
    } else if (st.liveDrawn) {
      drawAtlas(c, st.items, st.done, st.selId, st.placeLabel, st.hasBg);
      st.liveDrawn = false;
    }
    return;
  }
  const c = $('#mapCanvas'); if (!c) return;
  if (st.hasVector) {
    const live = computeLiveInfo(ui.mapEra || null);
    if (!live) { render(); return; }
    if (live.place.id !== st.placeId || live.mapId !== st.mapId) { render(); return; }
    drawLiveOverlay(c, live.trailFrac, live.curFrac, live.deg, ui.mapTrail !== false, true);
  } else {
    drawTrail(c, S ? S.trail : [], m.stage_id || '', {era: ui.mapEra || undefined, follow: ui.mapFollow === true, deg: deg, showTrail: ui.mapTrail !== false});
  }
  const p = m.player_pos || [];
  const ce = document.getElementById('liveCoords'); if (ce) ce.textContent = 'x ' + f2(p[0]) + '  y ' + f2(p[1]) + '  z ' + f2(p[2]);
  const cp = document.getElementById('liveCompass'); if (cp) cp.style.transform = 'rotate(' + deg.toFixed(0) + 'deg)';
}

async function refresh() {
  try {
    const r = await fetch('/api/full', {cache: 'no-store'});
    if (!r.ok) throw new Error('http ' + r.status);
    S = await r.json(); lastGood = Date.now();
    if (!bootPainted) { bootPainted = true; if (route !== 'home' && route !== 'map' && route !== 'quiz' && route !== 'ocarina') { render(); return; } }
    const tr = S.trail || []; const last = tr.length ? tr[tr.length - 1].t : null;
    const age = last ? Math.max(0, S.now - last) : null;
    if (age != null && age < 60) $('#dot').classList.add('on'); else $('#dot').classList.remove('on');
    $('#statusText').textContent = age == null
      ? ((S.game_connected || (S.logins || 0) > 0) ? t('wait_map') : t('wait_game'))
      : (age < 10 ? tf('online_sec', {n: age.toFixed(0)}) : tf('online_pos', {n: Math.round(age)}));
    if (route === 'home') {
      const hf = $('#homeFoot');
      if (hf) hf.textContent = tf('home_foot', {l: S.logins, d: S.counters.docs, u: S.counters.uploads, r: S.counters.reports});
    } else if (route === 'map') { learnFlagMaps(); tickMap(); }
  } catch (err) {
    if (Date.now() - lastGood > 4000) { $('#dot').classList.remove('on'); $('#statusText').textContent = t('offline'); }
  }
}

$('#homeBtn').addEventListener('click', () => { location.hash = '#/'; });
$('#refreshBtn').addEventListener('click', async () => { await refresh(); render(); });

route = parseRoute();
render();
refresh();
setInterval(refresh, 1000);
