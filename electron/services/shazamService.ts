import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import type { CookieAuthConfig } from './streamResolver';
import { fullLengthBonus } from '../../src/djay/length';

export interface ShazamTrackInfo {
  found: boolean;
  title?: string;
  artist?: string;
  album?: string;
  coverArt?: string;
  genres?: string[];
  error?: string;
}

export type AnisongTier = 'NCOP/NCED' | 'OP/ED' | 'LIVE' | 'PV' | 'MAD' | 'VIDEO';

export interface AnisongVideoCandidate {
  id: string;
  title: string;
  url: string;
  thumbnail: string;
  duration: number;
  channel: string;
  platform: 'youtube' | 'bilibili';
  tier: AnisongTier;
  isOfficial: boolean;
  score: number;
}

const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// Strict filter to exclude AI-generated / AI-cover / AIOP / AIED / AI upscale / AI live-action / AI-tag videos
const AI_TAG_REGEX =
  /(?:^|[\s#【\[(\/_-])(?:ai|aigc)(?:[\s】\])\/_-]|$)|\b(?:ai(?:op|ed|mv|pv|amv|mad|cover|art|gen|generated|video|version|ver|anime|remix|upscale|song|music|singer|voice|edit|animation|live|vertv)|ai\s*(?:op|ed|mv|pv|cover|mad|amv|generated|video|version|art|anime|remix|upscale|song|music|singer|voice|edit|animation|live)|aigc|suno|udio|sora|runway|kling|pika|midjourney|stable\s*diffusion|comfyui|rvc|diff-svc|so-vits|vits)\b|ai\s*(?:翻唱|翻拍|重绘|真人|实拍|绘图|生成|制作|重制|修复|扩图|动画|插画|视频|混剪|超分|补帧|カバー|イラスト|動画|作画|アニメ|実写|アップスケーリング|補間)|生成してみた|真人版|实拍版|人工知能/i;

// Hard-exclude fan covers, band/instrument play-throughs, VTuber covers/clips, bootleg remixes, rhythm-game charts,
// piano/sheet tutorials, wotagei/dance covers, hand-drawn (手书/手書/描いてみた), reactions, MMD, karaoke, compilations, CMs
// Note: "試聴/试听" is handled contextually in isExcludedVideo() so official label preview videos (e.g. KADOKAWAanime 試聴動画) are preserved!
const FAN_COVER_OR_AUDIO_REGEX =
  /\b(?:bass|guitar|drum|piano|violin|cello|flute|trumpet|sax|ukulele|acoustic|band|vocal|english|spanish|russian|french|german|italian|portuguese|indonesian|thai|vietnamese|korean|metal|rock|jazz|lofi|lo-fi|orchestral|synth|chiptune|8-?bit|fingerstyle|a\s*capp?ella)\s*(?:cover|version|ver\.?|fandub|dub|arrangement|tutorial)\b|\b(?:fandub|cover\s+by|covered\s+by|synthesia|karaoke|ktv|off\s*vocal|instrumental|music\s*box|nightcore|slowed|reverb|bootleg|remix|mashup|sped\s*up|eurobeat|hardstyle|guitar\s*tab|bass\s*tab|sheet\s*music|piano\s*sheets?|master\s+ap|1\s*hour|10\s*hours|romanji\s*lyrics|romaji\s*lyrics|color\s*coded\s*lyrics|kan\/rom\/eng|eng\s*trans|no\s*music\s*no\s*life|unboxing|reaction|gameplay|all\s*perfect|full\s*combo|mmd|utau|synthesizer\s*v|cevio|tv\s*spot|crossfade|medley|8-?bit|chiptune|vtuber|hololive|nijisanji|maimai|chunithm|arcaea|phigros|cytus|dtxmania|clone\s*hero|audiosurf|beat\s*saber|stepmania|project\s*diva|livehouse|\(drums\)|\(guitar\)|\(bass\)|pellek|raon\s*lee|leeandlie|amalee|animenz|theishter|fonzi\s*m|anime\s*on\s*piano)\b|(?:^|[\s【\[(\/_\-「『（」』）])(?:cm|midi|15秒cm|30秒cm|15秒\s*ver\.?|30秒\s*ver\.?|60秒\s*ver\.?)(?:[\s】\])\/_\-」』）「『（]|$)|(?:\s|\/)tab$|弾いてみた|弾いてみました|叩いてみた|叩いてみました|歌ってみた|歌ってみました|歌って|歌った|吹いてみた|吹いてみました|踊ってみた|踊ってみました|描いてみた|描いてみました|演奏してみた|演奏してみました|振り付け|ヲタ芸|wota艺|编舞|翻跳|宅舞|バンドで|描いた|手書|手书|手绘|手描|手描き|弾き語り|カバー|アカペラ|吹奏楽|オルゴール|ピアノ|ベース\s*演奏|コラボ歌唱|フル尺歌唱|クロスフェード|メドレー|ニコカラ|にこから|カラオケ|卡拉ok|纯k|投屏|跟唱|音mad|松岡修造|歌枠|初見|初见|リアクション|感想|比較|对比|並べて|side\s*by\s*side|全季|合集|全集|まとめ|全op|全ed|8bit版|弹唱|翻唱|翻奏|翻弹|翻吹|合奏|合唱|解说|吐槽|杂谈|贝斯|吉他|架子鼓|钢琴|小提琴|二胡|古筝|唢呐|口琴|指弹|纯音乐|伴奏|无损音质|附谱|乐谱|楽譜|琴谱|动态谱|光遇|重音テト|スクフェス|スクスタ|school\s*idol\s*festival|ダンスレボリューション|太鼓の達人|音ゲー|譜面|谱面|舞萌|紫谱|白谱|红谱|音游|中二节奏|切り抜き|切抜き|ホロライブ|にじさんじ|全部俺|フラゲ|開封|动漫音乐推荐|动画音乐推荐|歌曲推荐|音乐推荐|滚动歌词|逐拍发音|角色分配|原声带|恐怖规则怪谈|音符盒|红石音乐|我的世界|冰与火|自制谱|ペイント|ダンスプラクティス|振付動画|\b(?:adofai|osu!?|minecraft|paint\s*ver(?:sion)?|ms\s*paint|dance\s*practice|dance\s*movie)\b/i;

const UNOFFICIAL_OR_FAKE_REGEX =
  /非公式|非官方|ファンメイド|\b(?:unofficial|fan-?made|fake\s*(?:op|ed|opening|ending|pv|trailer))\b/i;

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&#x27;|&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

/**
 * Strips trailing Shazam edition/version qualifiers like "(Instrumental)", "(Off Vocal)",
 * "(TV Size)", "(Short Ver.)" so generic titles like "First Step (Instrumental)" search and
 * disambiguate cleanly as "First Step".
 */
function stripSongEditionSuffix(title: string): string {
  return decodeHtmlEntities(title)
    .normalize('NFKC')
    .replace(
      /\s*[\(\[【（]\s*(?:instrumental|off\s*vocal|karaoke|tv\s*size(?:\s*ver\.?)?|short\s*ver\.?|full\s*ver\.?|movie\s*ver\.?|anime\s*ver\.?|edit|remix|inst\.?)\s*[\)\]】）]\s*/gi,
      ' '
    )
    .replace(/\s*[-–—]\s*(?:instrumental|off\s*vocal|tv\s*size)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strips decorative Unicode symbols (☆ ★ ♪ * ＊ + × & ! ? ～ ・ etc.) that break YouTube/Bilibili
 * search queries and title matching on Anisongs like "いぇす!ゆゆゆ☆ゆるゆり♪♪" or "ひめごと*クライシスターズ" vs "ひめごと＊クライシスターズ".
 * Applies NFKC first so full-width/half-width ASCII & Katakana always match identically.
 */
function stripDecorativeSymbols(text: string): string {
  return decodeHtmlEntities(text)
    .normalize('NFKC')
    .replace(/([a-zA-Z])['’]s\b/gi, '$1')
    .replace(
      /[☆★♪♫♬♩♡♥❤❥❣✦✧✨❀✿❁⚡☀☁☂☃・･·•※†‡○●◎◇◆□■△▲▽▼→←↑↓↔⇒⇐⇔*＊+＋×÷=＝#＃@＠%％&＆∞°^＾`´!！?？~～〜,，.。:：;；\/／\\|｜'"“”‘’\(\)（）\[\]【】「」『』《》〈〉\-–—_]+/g,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
}

const KANA_ROMAJI_DIGRAPHS: Record<string, string> = {
  きゃ: 'kya', きゅ: 'kyu', きょ: 'kyo',
  しゃ: 'sha', しゅ: 'shu', しょ: 'sho',
  ちゃ: 'cha', ちゅ: 'chu', ちょ: 'cho',
  にゃ: 'nya', にゅ: 'nyu', にょ: 'nyo',
  ひゃ: 'hya', ひゅ: 'hyu', ひょ: 'hyo',
  みゃ: 'mya', みゅ: 'myu', みょ: 'myo',
  りゃ: 'rya', りゅ: 'ryu', りょ: 'ryo',
  ぎゃ: 'gya', ぎゅ: 'gyu', ぎょ: 'gyo',
  じゃ: 'ja', じゅ: 'ju', じょ: 'jo',
  びゃ: 'bya', びゅ: 'byu', びょ: 'byo',
  ぴゃ: 'pya', ぴゅ: 'pyu', ぴょ: 'pyo',
  ふぁ: 'fa', ふぃ: 'fi', ふぇ: 'fe', ふぉ: 'fo',
  てぃ: 'ti', でぃ: 'di', しぇ: 'she', じぇ: 'je', ちぇ: 'che',
  うぃ: 'wi', うぇ: 'we', うぉ: 'wo', ゔぁ: 'va', ゔぃ: 'vi', ゔぇ: 've', ゔぉ: 'vo',
  つぁ: 'tsa', つぃ: 'tsi', つぇ: 'tse', つぉ: 'tso',
};

const KANA_ROMAJI_SINGLES: Record<string, string> = {
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o',
  か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so',
  た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no',
  は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo',
  ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro',
  わ: 'wa', を: 'wo', ん: 'n',
  が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo',
  だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo',
  ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ペ: 'pe', ぺ: 'pe', ぽ: 'po',
  ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o', ゔ: 'vu',
};

/**
 * Converts pure/mostly Hiragana/Katakana song titles (e.g. "ノーポイッ!") into Hepburn Romaji
 * ("nopoi") so official English-titled YouTube anime OP uploads like `"No Poi!"` match accurately.
 */
function kanaToRomaji(text: string): string {
  const cleaned = stripDecorativeSymbols(text);
  if (!cleaned) return '';
  // Convert Katakana (0x30A1..0x30F6) to Hiragana (0x3041..0x3096)
  let hira = '';
  let kanaCount = 0;
  let cjkCount = 0;
  for (const ch of cleaned) {
    const code = ch.charCodeAt(0);
    if (code >= 0x30a1 && code <= 0x30f6) {
      hira += String.fromCharCode(code - 0x60);
      kanaCount++;
    } else if ((code >= 0x3041 && code <= 0x3096) || ch === 'ー') {
      hira += ch;
      kanaCount++;
    } else if (code >= 0x4e00 && code <= 0x9fff) {
      cjkCount++;
      hira += ' ';
    } else {
      hira += ch.toLowerCase();
    }
  }
  // Only generate romaji alias when the title is predominantly kana (no untranslatable Kanji)
  if (kanaCount < 3 || cjkCount > 0) return '';

  let out = '';
  for (let i = 0; i < hira.length; i++) {
    const ch = hira[i];
    if (ch === 'ー') {
      continue; // Long vowel mark omitted to match common anime romaji ("ノーポイッ" -> "nopoi")
    }
    if (ch === 'っ') {
      const nextTwo = hira.slice(i + 1, i + 3);
      const nextRom = KANA_ROMAJI_DIGRAPHS[nextTwo] ?? KANA_ROMAJI_SINGLES[hira[i + 1] ?? ''] ?? '';
      if (nextRom && /^[a-z]/.test(nextRom) && !/^[aeiou]/.test(nextRom)) {
        out += nextRom[0];
      }
      continue;
    }
    const pair = hira.slice(i, i + 2);
    if (KANA_ROMAJI_DIGRAPHS[pair]) {
      out += KANA_ROMAJI_DIGRAPHS[pair];
      i++;
      continue;
    }
    if (KANA_ROMAJI_SINGLES[ch]) {
      out += KANA_ROMAJI_SINGLES[ch];
    } else {
      out += ch;
    }
  }
  return out.replace(/\s+/g, ' ').trim();
}

const TRAD_TO_SIMP_MAP: Record<string, string> = {
  請: '请', 問: '问', 來: '来', 點: '点', 嗎: '吗', 動: '动', 畫: '画',
  戀: '恋', 愛: '爱', 學: '学', 園: '园', 戰: '战', 記: '记', 語: '语',
  進: '进', 擊: '击', 滅: '灭', 術: '术', 迴: '回', 轉: '转', 異: '异',
  櫻: '樱', 莊: '庄', 寵: '宠', 貓: '猫', 國: '国', 際: '际', 聲: '声',
  優: '优', 樂: '乐', 團: '团', 夢: '梦', 銀: '银', 涼: '凉', 宮: '宫',
  憂: '忧', 鬱: '郁', 輕: '轻', 紅: '红', 蓮: '莲', 華: '华', 劍: '剑',
  偽: '伪', 終: '终', 結: '结', 熾: '炽', 鈴: '铃', 戶: '户', 締: '缔',
  獨: '独', 搖: '摇', 滾: '滚', 藥: '药', 師: '师', 輝: '辉', 實: '实',
  驗: '验', 機: '机', 關: '关', 係: '系', 時: '时', 間: '间', 飛: '飞',
  躍: '跃', 龍: '龙', 與: '与', 總: '总', 無: '无', 職: '职', 體: '体',
  經: '经', 歷: '历', 劇: '剧', 場: '场', 鐵: '铁', 砲: '炮', 電: '电',
  衛: '卫', 門: '门', 命: '命', 運: '运', 亞: '亚', 鄰: '邻', 繼: '继',
  續: '续', 號: '号', 碼: '码', 話: '话', 說: '说', 讓: '让', 給: '给',
  過: '过', 還: '还', 這: '这', 個: '个', 們: '们', 裡: '里', 邊: '边',
  後: '后', 發: '发', 現: '现', 開: '开', 變: '变', 樣: '样', 雙: '双',
  為: '为', 麼: '么', 從: '从', 聽: '听', 見: '见', 誰: '谁', 寫: '写',
  書: '书', 廣: '广', 島: '岛', 東: '东', 響: '响', 吹: '吹', 奏: '奏',
};

function toSimplifiedZh(text: string): string {
  let out = '';
  for (const ch of text) {
    out += TRAD_TO_SIMP_MAP[ch] ?? ch;
  }
  return out;
}

// Strictly match actual copyright-holder / official publisher CHANNEL names only (never video tags/titles)
// Supports concatenated YouTube handles like "KADOKAWAanime", "avexpictures", "AniplexUSA", "TOHOanimation"
const OFFICIAL_CHANNEL_REGEX =
  /(?:^|[\s_\-.])official(?:[\s_\-.]|$)|\b(?:vevo|aniplex\w*|toho\s*animation|kadokawa(?:anime)?|furyu(?:\s*pictures)?|anitone|mages\.?|lantis\w*|sony\s*music\w*|pony\s*canyon\w*|king\s*records|king\s*amusement\w*|nbcuniversal\w*|avex(?:\s*pictures)?|bandai\s*namco\w*|warner\s*bros\w*|mappa|ufotable|cloverworks|a-1\s*pictures|wit\s*studio|kyoto\s*animation|crunchyroll|ani-one|muse\s*asia|bushiroad\w*|flying\s*dog|sacra\s*music|victor\s*entertainment|universal\s*music\w*|polydor|a-sketch|toysfactory|dmm\s*pictures|vap\s*official|shochiku|happinet|good\s*smile|ksm\s*anime|nippon\s*columbia|bilibili)\b|(?<!非)公式|(?<!非)官方|アニプレックス|キングレコード|ぽにきゃん|ランティス|東宝|角川|フリュー|サンライズ|バンダイナムコ|ブシロード|バンドリちゃんねる|エイベックス|ソニーミュージック|フライングドッグ|コードギアスチャンネル|索尼音乐|索尼音樂|哔哩哔哩番剧|bilibili番剧|动画官方|アニメ公式|チャンネル公式/i;

const LIVE_25D_FRANCHISE_REGEX =
  /\b(?:love\s*live|lovelive|μ'?s|printemps|bibi|lily\s*white|aqours|saint\s*snow|cyaron|azalea|guilty\s*kiss|liella|catchu|kaleidoscore|5yncri5e|nijigasaki|qu4rtz|diverdiva|a\.?zu\.?na|r3birth|hasunosora|dollchestra|bang\s*dream|bandori|roselia|mygo|ave\s*mujica|poppin'?party|afterglow|pastel\*?palettes|morfonica|raise\s*a\s*suilen|hello,?\s*happy\s*world|togenashi\s*togeari|girls\s*band\s*cry|kessoku\s*band|bocchi\s*the\s*rock|idolmaster|imas|765pro|sidem|uma\s*musume|umamusume|project\s*sekai|d4dj|happy\s*around|peaky\s*p-?key|photon\s*maiden|merm4id|lyrical\s*lily|revue\s*starlight|franchouchou|walk[uü]re|symphogear|aikatsu|pripara|wake\s*up,?\s*girls|i☆ris|trysail|ensemble\s*stars|idolish7|animelo|anisama|lisani|shuka\s*saito|inori\s*minase|nana\s*mizuki|yui\s*ogura|maaya\s*uchida|kana\s*hanazawa|saori\s*hayami|sora\s*amamiya|nao\s*toyama|akari\s*kito|tomori\s*kusunoki|lisa|eir\s*aoi|fripside)\b|ラブライブ|ミューズ|虹ヶ咲|リエラ|蓮ノ空|スリーズブーケ|みらくらぱーく|バンドリ|ポピパ|ロゼリア|パスパレ|ハロー、?ハッピーワールド|トゲナシトゲアリ|ガールズバンドクライ|ガルクラ|結束バンド|ぼっち・ざ・ろっく|アイマス|アイドルマスター|シンデレラガールズ|デレマス|ミリオンライブ|ミリマス|シャイニーカラーズ|シャニマス|学園アイドルマスター|学マス|ウマ娘|トレセン学園|プロセカ|スタァライト|九九組|燐舞曲|ゾンビランドサガ|フランシュシュ|ワルキューレ|マクロス|シンフォギア|アイカツ|プリパラ|スフィア|ナナブンノニジュウニ|あんスタ|あんさんぶるスターズ|ヒプノシスマイク|ヒプマイ|アイナナ|刀剣乱舞|アニサマ|リスアニ|水瀬いのり|水樹奈々|小倉唯|内田真礼|花澤香菜|早見沙織|雨宮天|東山奈央|斉藤朱夏|鬼頭明里|楠木ともり|藍井エイル/i;

function getBinSearchDirs(): string[] {
  const dirs = [
    process.env.GUGUGAGA_RESOURCES_PATH
      ? path.join(process.env.GUGUGAGA_RESOURCES_PATH, 'bin')
      : '',
    process.resourcesPath ? path.join(process.resourcesPath, 'bin') : '',
    process.env.GUGUGAGA_APP_CWD
      ? path.join(process.env.GUGUGAGA_APP_CWD, 'bin')
      : '',
    path.join(process.cwd(), 'bin'),
  ];
  return Array.from(new Set(dirs.filter(Boolean)));
}

function findShazamExecutable(): string | null {
  const exeName = process.platform === 'win32' ? 'shazam_recognize.exe' : 'shazam_recognize';
  for (const dir of getBinSearchDirs()) {
    const c = path.join(dir, exeName);
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function findScriptPath(): string {
  for (const dir of getBinSearchDirs()) {
    const c = path.join(dir, 'shazam_recognize.py');
    if (fs.existsSync(c)) return c;
  }
  throw new Error('shazam_recognize.py not found in ./bin/');
}

function findYtDlpBinary(): string {
  const name = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';
  for (const dir of getBinSearchDirs()) {
    const c = path.join(dir, name);
    if (fs.existsSync(c)) return c;
  }
  return name;
}

function lowerProcessPriority(pid?: number): void {
  if (!pid) return;
  try {
    os.setPriority(pid, os.constants.priority.PRIORITY_BELOW_NORMAL);
  } catch {
    // Ignore OS permission errors
  }
}

interface DaemonPending {
  resolve: (info: ShazamTrackInfo) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

class ShazamDaemonClient {
  private proc: ChildProcess | null = null;
  private startPromise: Promise<boolean> | null = null;
  private stdoutBuf = '';
  private nextReqId = 1;
  private pending = new Map<number, DaemonPending>();
  private queue: Promise<void> = Promise.resolve();
  private idleTimer: NodeJS.Timeout | null = null;
  private daemonSupported = true;

  private static readonly IDLE_SHUTDOWN_MS = 5 * 60 * 1000;

  private resolveLaunchSpecs(): Array<{ cmd: string; args: string[] }> {
    const specs: Array<{ cmd: string; args: string[] }> = [];
    const bundledExe = findShazamExecutable();
    if (bundledExe) {
      specs.push({ cmd: bundledExe, args: ['--daemon'] });
    }
    try {
      const scriptPath = findScriptPath();
      if (process.platform === 'win32') {
        specs.push({ cmd: 'py', args: ['-3', scriptPath, '--daemon'] });
        specs.push({ cmd: 'python', args: [scriptPath, '--daemon'] });
      } else {
        specs.push({ cmd: 'python3', args: [scriptPath, '--daemon'] });
        specs.push({ cmd: 'python', args: [scriptPath, '--daemon'] });
      }
    } catch {
      // No python script fallback available
    }
    return specs;
  }

  private resetIdleTimer(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    if (this.proc) {
      this.idleTimer = setTimeout(() => {
        this.shutdown();
      }, ShazamDaemonClient.IDLE_SHUTDOWN_MS);
    }
  }

  private rejectAllPending(reason: string): void {
    for (const [id, entry] of this.pending.entries()) {
      clearTimeout(entry.timer);
      entry.reject(new Error(reason));
      this.pending.delete(id);
    }
  }

  private handleStdoutLine(rawLine: string): void {
    const line = rawLine.trim();
    if (!line) return;
    let parsed: { id?: number; result?: ShazamTrackInfo; ready?: boolean } | null = null;
    try {
      parsed = JSON.parse(line) as { id?: number; result?: ShazamTrackInfo; ready?: boolean };
    } catch {
      return;
    }
    if (typeof parsed?.id === 'number') {
      const entry = this.pending.get(parsed.id);
      if (entry) {
        clearTimeout(entry.timer);
        this.pending.delete(parsed.id);
        entry.resolve(parsed.result ?? { found: false });
      }
    }
  }

  private trySpawnDaemon(cmd: string, args: string[]): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      let settled = false;
      const proc = spawn(cmd, args, {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
      });
      lowerProcessPriority(proc.pid);

      const readyTimer = setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            proc.kill('SIGTERM');
          } catch {
            // Ignore
          }
          resolve(false);
        }
      }, 15000);

      let buf = '';
      const onData = (d: Buffer) => {
        buf += d.toString('utf8');
        let idx: number;
        while ((idx = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          if (!line) continue;
          if (!settled) {
            try {
              const msg = JSON.parse(line) as { ready?: boolean };
              if (msg?.ready) {
                settled = true;
                clearTimeout(readyTimer);
                this.proc = proc;
                this.stdoutBuf = buf;
                proc.stdout?.off('data', onData);
                proc.stdout?.on('data', (chunk: Buffer) => {
                  this.stdoutBuf += chunk.toString('utf8');
                  let nl: number;
                  while ((nl = this.stdoutBuf.indexOf('\n')) >= 0) {
                    const outLine = this.stdoutBuf.slice(0, nl);
                    this.stdoutBuf = this.stdoutBuf.slice(nl + 1);
                    this.handleStdoutLine(outLine);
                  }
                });
                this.resetIdleTimer();
                resolve(true);
                return;
              }
            } catch {
              // Ignore non-JSON startup line
            }
          }
        }
      };

      proc.stdout?.on('data', onData);
      proc.stderr?.on('data', () => {
        // Drain stderr so the pipe buffer never blocks the child process
      });

      proc.on('error', () => {
        if (!settled) {
          settled = true;
          clearTimeout(readyTimer);
          resolve(false);
        }
      });

      proc.on('close', () => {
        if (this.proc === proc) {
          this.proc = null;
          this.stdoutBuf = '';
          if (this.idleTimer) {
            clearTimeout(this.idleTimer);
            this.idleTimer = null;
          }
          this.rejectAllPending('Shazam daemon exited unexpectedly');
        }
        if (!settled) {
          settled = true;
          clearTimeout(readyTimer);
          resolve(false);
        }
      });
    });
  }

  async ensureStarted(): Promise<boolean> {
    if (!this.daemonSupported) return false;
    if (this.proc && !this.proc.killed && this.proc.exitCode === null) {
      this.resetIdleTimer();
      return true;
    }
    if (this.startPromise) return this.startPromise;

    this.startPromise = (async () => {
      const specs = this.resolveLaunchSpecs();
      for (const spec of specs) {
        const ok = await this.trySpawnDaemon(spec.cmd, spec.args);
        if (ok) return true;
      }
      // Binary is likely an older single-shot build without --daemon; fall back permanently
      this.daemonSupported = false;
      return false;
    })();

    try {
      return await this.startPromise;
    } finally {
      this.startPromise = null;
    }
  }

  async recognize(wavPath: string): Promise<ShazamTrackInfo | null> {
    let release!: () => void;
    const prev = this.queue;
    this.queue = new Promise<void>((r) => {
      release = r;
    });
    await prev;

    try {
      const ready = await this.ensureStarted();
      if (!ready || !this.proc || !this.proc.stdin || this.proc.stdin.destroyed) {
        return null;
      }

      const id = this.nextReqId++;
      this.resetIdleTimer();

      return await new Promise<ShazamTrackInfo>((resolve, reject) => {
        const timer = setTimeout(() => {
          this.pending.delete(id);
          // Restart wedged daemon cleanly on timeout
          this.shutdown();
          reject(new Error('Shazam recognition timed out (25s). Please try again.'));
        }, 25000);

        this.pending.set(id, { resolve, reject, timer });
        try {
          this.proc!.stdin!.write(`${JSON.stringify({ id, path: wavPath })}\n`);
        } catch (err) {
          clearTimeout(timer);
          this.pending.delete(id);
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      });
    } finally {
      release();
    }
  }

  shutdown(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    const proc = this.proc;
    this.proc = null;
    this.stdoutBuf = '';
    this.rejectAllPending('Shazam daemon stopped');
    if (proc && !proc.killed) {
      try {
        if (proc.stdin && !proc.stdin.destroyed) {
          proc.stdin.write(`${JSON.stringify({ cmd: 'quit' })}\n`);
          proc.stdin.end();
        }
      } catch {
        // Ignore write errors
      }
      const killTimer = setTimeout(() => {
        try {
          if (proc.exitCode === null && !proc.killed) proc.kill('SIGTERM');
        } catch {
          // Ignore
        }
      }, 600);
      killTimer.unref?.();
    }
  }
}

const shazamDaemon = new ShazamDaemonClient();

export function warmupShazamDaemon(): void {
  void shazamDaemon.ensureStarted();
}

export function shutdownShazamDaemon(): void {
  shazamDaemon.shutdown();
}

function runShazamRecognizerSingleShot(wavPath: string): Promise<ShazamTrackInfo> {
  const trySpawn = (cmd: string, args: string[]) =>
    new Promise<ShazamTrackInfo>((resolve, reject) => {
      const proc = spawn(cmd, args, {
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
      });
      lowerProcessPriority(proc.pid);
      let stdout = '';
      let stderr = '';
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          if (!proc.killed) proc.kill('SIGTERM');
          reject(new Error('Shazam recognition timed out (25s). Please try again.'));
        }
      }, 25000);

      proc.stdout.on('data', (d: Buffer) => {
        stdout += d.toString('utf8');
      });
      proc.stderr.on('data', (d: Buffer) => {
        stderr += d.toString('utf8');
      });
      proc.on('error', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      });
      proc.on('close', (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        const trimmed = stdout.trim();
        if (trimmed) {
          try {
            resolve(JSON.parse(trimmed) as ShazamTrackInfo);
            return;
          } catch {
            // Fall through
          }
        }
        reject(
          new Error(
            stderr.trim() ||
              `shazamio exited with code ${code}. Ensure Shazam engine is intact.`
          )
        );
      });
    });

  // 1) Prefer bundled zero-dependency standalone executable (no Python required on end-user PCs!)
  const bundledExe = findShazamExecutable();
  if (bundledExe) {
    return trySpawn(bundledExe, [wavPath]);
  }

  // 2) Fallback to Python script in dev/non-Windows environments
  const scriptPath = findScriptPath();
  if (process.platform === 'win32') {
    return trySpawn('py', ['-3', scriptPath, wavPath]).catch(() =>
      trySpawn('python', [scriptPath, wavPath])
    );
  }
  return trySpawn('python3', [scriptPath, wavPath]).catch(() =>
    trySpawn('python', [scriptPath, wavPath])
  );
}

let wavSeq = 0;

export async function recognizeAudioWav(wavBytes: Uint8Array): Promise<ShazamTrackInfo> {
  const tempPath = path.join(
    os.tmpdir(),
    `gugugaga-shazam-${process.pid}-${++wavSeq}.wav`
  );
  await fs.promises.writeFile(tempPath, Buffer.from(wavBytes));
  try {
    const daemonRes = await shazamDaemon.recognize(tempPath);
    if (daemonRes !== null) {
      return daemonRes;
    }
    return await runShazamRecognizerSingleShot(tempPath);
  } finally {
    void fs.promises.unlink(tempPath).catch(() => {});
  }
}

function isExcludedVideo(title: string, channel: string, tags = '', artist = ''): boolean {
  // Normalize NFKC so half-width Katakana (ﾍﾞｰｽ, ﾋﾟｱﾉ) and full-width ASCII (ＡＩ, ＣＭ) are caught uniformly
  const combined = `${title} ${channel} ${tags}`.normalize('NFKC');
  const normTitle = title.normalize('NFKC');
  if (AI_TAG_REGEX.test(combined)) return true;
  if (FAN_COVER_OR_AUDIO_REGEX.test(combined)) return true;

  const isOfficialCh = OFFICIAL_CHANNEL_REGEX.test(channel);
  const artistLower = stripDecorativeSymbols(artist).toLowerCase();
  const chLower = stripDecorativeSymbols(channel).toLowerCase();
  const isArtistChannel =
    artistLower.length >= 2 && (chLower === artistLower || chLower.includes(artistLower));

  // Allow official publisher/artist single-song "試聴動画" (e.g. KADOKAWAanime 【やがて君になる】EDテーマ「hectopascal」試聴動画),
  // but exclude unofficial fan "試聴/试听" rips and full-album/mini-album crossfades ("全曲試聴", "ミニアルバム", "ダイジェスト")
  if (
    /試聴|试听/i.test(combined) &&
    ((!isOfficialCh && !isArtistChannel) ||
      /全曲試聴|全曲试听|ダイジェスト|digest|ミニアルバム|アルバム|クロスフェード/i.test(normTitle))
  ) {
    return true;
  }

  // Exclude standalone "cover" unless official publisher/artist channel
  if (/\bcover\b/i.test(normTitle) && !isOfficialCh && !isArtistChannel) {
    return true;
  }

  // Exclude cross-anime OP swap / parody mashups (e.g. "残酷な天使のテーゼ×ジョジョ2部op", "CODE GEASS X 残酷な天使のテーゼ")
  if (
    !isOfficialCh &&
    !isArtistChannel &&
    (/(?:×|\s+x\s+)[^×\n]{1,24}(?:op|ed|部|opening|ending)/i.test(normTitle) ||
      /(?:code\s*geass|jojo|naruto|bleach|blue\s*archive|genshin|avatar)[^a-z\n]{0,6}(?:x|×|\|)/i.test(
        normTitle
      ))
  ) {
    return true;
  }

  // Exclude VTuber / Utaite "【オリジナルMV】" / "【原创MV】" fan covers when uploader isn't the official artist/publisher
  if (
    /(?:オリジナル\s*mv|原创\s*mv)/i.test(normTitle) &&
    !isOfficialCh &&
    !isArtistChannel
  ) {
    return true;
  }

  // Exclude titles formatted as "「Song / OriginalArtist」【OtherSinger】" (VTuber/fan cover credit pattern)
  if (
    artistLower.length >= 2 &&
    !isOfficialCh &&
    !isArtistChannel &&
    /[「『][^」』]+\/\s*[^」』]+[」』]\s*【[^】]+】/.test(normTitle)
  ) {
    return true;
  }

  return false;
}

function computeTitleRelevance(
  songTitle: string,
  candidateTitle: string,
  romajiAlias = ''
): number {
  const norm = (s: string) => stripDecorativeSymbols(s).toLowerCase();
  const compact = (s: string) => norm(s).replace(/\s+/g, '');

  const needle = norm(songTitle);
  const hay = norm(candidateTitle);
  const hayCompact = compact(candidateTitle);
  if (!needle) return 0;

  // Exact match either with spaces or symbol-stripped compact form (e.g. "いぇすゆゆゆゆるゆり")
  if (hay.includes(needle) || hayCompact.includes(compact(needle))) {
    return 160;
  }

  // Romaji match for pure-kana songs whose official YT OP uses English/Romaji (e.g. "ノーポイッ" -> "No Poi!")
  const romCompact = romajiAlias.replace(/\s+/g, '').toLowerCase();
  if (romCompact.length >= 4 && hayCompact.includes(romCompact)) {
    return 155;
  }

  // Token overlap (supports English/Romaji words and CJK/Japanese substrings)
  const stopWords = new Set(['the', 'a', 'an', 'in', 'of', 'to', 'and', 'feat', 'ft', 'ver', 'version']);
  const tokens = needle
    .split(' ')
    .filter((w) => w.length >= 2 && !stopWords.has(w));

  if (tokens.length === 0) {
    return hay.includes(needle) ? 140 : -150;
  }

  let matched = 0;
  for (const tok of tokens) {
    if (hay.includes(tok)) matched++;
  }
  const ratio = matched / tokens.length;

  if (ratio >= 0.75) return 110;
  if (ratio >= 0.5) return 45;
  // Unrelated song by the same artist -> strongly demote
  return -200;
}

/**
 * Anisong VJ priority scoring engine:
 * 1. NCOP / NCED (creditless OP/ED) — highest priority
 * 2. Official OP / ED
 * 3. Live / Concert (boosted for 2.5D franchises like Love Live / BanG Dream / Animelo)
 * 4. Official MV / Anime PV (especially for insert songs & character songs)
 * 5. MAD / AMV — lowest priority (pure AMV demoted below official/PV/Live)
 */
interface ElectronNetLike {
  request: (options: {
    method?: string;
    url: string;
    useSessionCookies?: boolean;
  }) => {
    setHeader: (name: string, value: string) => void;
    on: (event: string, listener: (...args: unknown[]) => void) => void;
    write: (chunk: string | Buffer) => void;
    end: () => void;
    abort: () => void;
  };
}

let cachedElectronNet: ElectronNetLike | null | undefined;

function getElectronNet(): ElectronNetLike | null {
  if (cachedElectronNet !== undefined) return cachedElectronNet;
  try {
    // Works in both Electron Main Process and Electron 33 UtilityProcess,
    // automatically inheriting Windows System Proxy / PAC / VPN rules!
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const electronMod = require('electron') as { net?: ElectronNetLike };
    if (electronMod?.net && typeof electronMod.net.request === 'function') {
      cachedElectronNet = electronMod.net;
      return cachedElectronNet;
    }
  } catch {
    // Running outside Electron (e.g. standalone Node test)
  }
  cachedElectronNet = null;
  return null;
}

async function httpRequestText(
  url: string,
  options: {
    method?: 'GET' | 'POST';
    headers?: Record<string, string>;
    body?: string;
    timeoutMs?: number;
    maxBytes?: number;
  } = {}
): Promise<{ status: number; text: string }> {
  const method = options.method ?? 'GET';
  const headers = options.headers ?? {};
  const body = options.body;
  const timeoutMs = options.timeoutMs ?? 5500;
  const maxBytes = options.maxBytes ?? 3_500_000;

  const electronNet = getElectronNet();
  if (electronNet) {
    const netResult = await new Promise<{ status: number; text: string }>((resolve) => {
      let settled = false;
      const done = (status: number, text: string) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ status, text });
      };

      let req: ReturnType<ElectronNetLike['request']>;
      try {
        req = electronNet.request({ method, url, useSessionCookies: false });
      } catch {
        resolve({ status: 0, text: '' });
        return;
      }

      for (const [k, v] of Object.entries(headers)) {
        if (k.toLowerCase() === 'accept-encoding' || k.toLowerCase() === 'content-length') {
          continue; // Chromium handles compression & length automatically
        }
        try {
          req.setHeader(k, v);
        } catch {
          // Ignore disallowed header
        }
      }

      const timer = setTimeout(() => {
        try {
          req.abort();
        } catch {
          // Ignore
        }
        done(0, '');
      }, timeoutMs);

      req.on('response', (resObj: unknown) => {
        const res = resObj as {
          statusCode?: number;
          on: (event: string, listener: (...args: unknown[]) => void) => void;
        };
        const status = res.statusCode ?? 0;
        const chunks: Buffer[] = [];
        let total = 0;
        res.on('data', (chunk: unknown) => {
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
          total += buf.length;
          if (total <= maxBytes) chunks.push(buf);
        });
        res.on('end', () => {
          done(status, Buffer.concat(chunks).toString('utf8'));
        });
        res.on('error', () => done(status, ''));
      });

      req.on('error', () => done(0, ''));
      if (body !== undefined) {
        req.write(body);
      }
      req.end();
    });

    if (netResult.status > 0 || netResult.text) {
      return netResult;
    }
  }

  return new Promise<{ status: number; text: string }>((resolve) => {
    const outHeaders: Record<string, string | number> = {
      'Accept-Encoding': 'gzip, deflate, br',
      ...headers,
    };
    if (body !== undefined) {
      outHeaders['Content-Length'] = Buffer.byteLength(body, 'utf8');
    }

    const req = https.request(
      url,
      { method, headers: outHeaders, timeout: timeoutMs },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 400) {
          res.resume();
          resolve({ status, text: '' });
          return;
        }
        const encoding = String(res.headers['content-encoding'] ?? '').toLowerCase();
        const stream =
          encoding === 'gzip'
            ? res.pipe(zlib.createGunzip())
            : encoding === 'br'
            ? res.pipe(zlib.createBrotliDecompress())
            : encoding === 'deflate'
            ? res.pipe(zlib.createInflate())
            : res;

        const chunks: Buffer[] = [];
        let total = 0;
        stream.on('data', (chunk: Buffer) => {
          total += chunk.length;
          if (total <= maxBytes) chunks.push(chunk);
        });
        stream.on('end', () => {
          resolve({ status, text: Buffer.concat(chunks).toString('utf8') });
        });
        stream.on('error', () => resolve({ status, text: '' }));
      }
    );
    req.on('error', () => resolve({ status: 0, text: '' }));
    req.on('timeout', () => {
      req.destroy();
      resolve({ status: 0, text: '' });
    });
    if (body !== undefined) {
      req.write(body);
    }
    req.end();
  });
}

async function httpsGetJson<T>(
  url: string,
  timeoutMs = 2800,
  extraHeaders?: Record<string, string>
): Promise<T | null> {
  const { status, text } = await httpRequestText(url, {
    method: 'GET',
    headers: {
      'User-Agent': 'GUGUGAGAVJDesktop/1.0 (https://github.com/gugugagavj)',
      Accept: 'application/json',
      ...extraHeaders,
    },
    timeoutMs,
  });
  if ((status && status >= 400) || !text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

interface AnimeTieUpInfo {
  anime: string;
  animeEn: string;
  animeZh: string;
  artistEn: string;
  theme: 'OP' | 'ED' | 'INSERT' | '';
  explicitSeason: number; // Only set when Wikipedia explicitly states 第N期 / Season N
  expectedSeason: number; // Used for rejecting wrong-season unrelated uploads (e.g. S2/S3 when S1)
}

function hasSequelMarkerInAnimeTitle(animeTitle: string): boolean {
  return /\?\?|♪♪|!!|！！|第[2-9]期|\b(?:2nd|3rd|4th|ii|iii|iv|season\s*[2-9]|bloom|next|final|encore|ova|shippuden|brotherhood|after\s*story|alternative)\b|[2-9]期|続/i.test(
    animeTitle
  );
}

function detectExplicitSeasonFromTitle(text: string): number {
  const norm = text.normalize('NFKC');
  const cnMap: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };
  const m1 = /第\s*([1-6一二三四五六])\s*[期季]/.exec(norm);
  if (m1?.[1]) return cnMap[m1[1]] ?? Number(m1[1]);
  const m2 = /([2-6])\s*[期季]/.exec(norm);
  if (m2?.[1]) return Number(m2[1]);
  const m3 = /\b(?:season\s*|s)([1-6])\b/i.exec(norm);
  if (m3?.[1]) return Number(m3[1]);
  const m4 = /\b(?:op|ed)\s*([2-6])\b/i.exec(norm);
  if (m4?.[1]) return Number(m4[1]);
  return 0;
}

/**
 * Disambiguation-proof Japanese Wikipedia anime tie-up + multilingual (EN/ZH anime & EN artist) resolver:
 * 1. Always requests `prop=extracts|pageprops` and HARD-REJECTS disambiguation pages (`pageprops.disambiguation`)
 *    so homonym songs like "INNOCENCE" (Eir Aoi = SAO vs 20th Century = Eyeshield 21) NEVER cross-contaminate!
 * 2. Prioritizes dedicated song+artist disambiguated pages (`INNOCENCE (藍井エイルの曲)`) BEFORE bare song titles.
 * 3. In one fast `langlinks` batch call, resolves EN anime title, Simplified ZH anime title, and EN artist name!
 */
async function lookupAnimeTieUpFromWikipedia(
  songTitle: string,
  artist: string
): Promise<AnimeTieUpInfo> {
  const empty: AnimeTieUpInfo = {
    anime: '',
    animeEn: '',
    animeZh: '',
    artistEn: '',
    theme: '',
    explicitSeason: 0,
    expectedSeason: 0,
  };
  const rawSongTrimmed = songTitle.trim();
  const cleanTitle = stripDecorativeSymbols(songTitle);
  const rawArtistFirst = artist
    .split(/[,&、＆]|feat\.?|ft\.?/i)[0]
    ?.replace(/[\(（]\s*(?:cv\.?|CV\.?)[^\)）]*[\)）]/gi, '')
    .trim() ?? '';
  const cleanArtist = stripDecorativeSymbols(rawArtistFirst);
  if (!cleanTitle || !cleanArtist) return empty;
  const compactTitle = cleanTitle.replace(/\s+/g, '').toLowerCase();
  const artistCheckToken = cleanArtist.split(/\s+/)[0]?.toLowerCase() ?? '';
  const containsSong = (hay: string) => {
    const cHay = stripDecorativeSymbols(hay).replace(/\s+/g, '').toLowerCase();
    return cHay.includes(compactTitle);
  };
  const containsArtist = (hay: string) => {
    if (artistCheckToken.length < 2) return true;
    const cHay = stripDecorativeSymbols(hay).toLowerCase();
    const cHayCompact = cHay.replace(/\s+/g, '');
    const cleanArtistCompact = cleanArtist.replace(/\s+/g, '').toLowerCase();
    return (
      cHay.includes(cleanArtist.toLowerCase()) ||
      cHayCompact.includes(cleanArtistCompact) ||
      cHay.includes(artistCheckToken)
    );
  };

  type BaseTieUp = Omit<AnimeTieUpInfo, 'animeEn' | 'animeZh' | 'artistEn'>;

  const parseTieUpFromText = (txt: string): BaseTieUp | null => {
    const m =
      /(?:テレビアニメ|TVアニメ|アニメ映画|劇場版アニメ|劇場アニメ|Webアニメ|アニメ|OVA)[^『「\n]{0,22}[『「]([^』」]{2,45})[』」]([^\n。]{0,80})/.exec(
        txt
      );
    if (m?.[1]) {
      const anime = m[1].trim();
      const tail = m[2] ?? '';
      if (anime.toLowerCase() === cleanTitle.toLowerCase()) return null;
      const theme: 'OP' | 'ED' | 'INSERT' | '' = /エンディング|\bED\b/i.test(tail)
        ? 'ED'
        : /オープニング|\bOP\b/i.test(tail)
        ? 'OP'
        : /挿入歌|劇中歌|insert/i.test(tail)
        ? 'INSERT'
        : '';
      const explicitSeason = detectExplicitSeasonFromTitle(tail);
      const expectedSeason =
        explicitSeason || (theme && !hasSequelMarkerInAnimeTitle(anime) ? 1 : 0);
      return { anime, theme, explicitSeason, expectedSeason };
    }
    const m2 =
      /[『「]([^』」]{2,45})[』」](?:の|第\d期|[^。\n]{0,20}?)(オープニング|エンディング|主題歌|挿入歌|劇中歌|OP|ED)/.exec(
        txt
      );
    if (m2?.[1]) {
      const anime = m2[1].trim();
      if (anime.toLowerCase() === cleanTitle.toLowerCase()) return null;
      const theme: 'OP' | 'ED' | 'INSERT' | '' = /エンディング|ED/i.test(m2[2])
        ? 'ED'
        : /オープニング|OP/i.test(m2[2])
        ? 'OP'
        : /挿入歌|劇中歌/i.test(m2[2])
        ? 'INSERT'
        : '';
      const explicitSeason = detectExplicitSeasonFromTitle(m2[0]);
      const expectedSeason =
        explicitSeason || (theme && !hasSequelMarkerInAnimeTitle(anime) ? 1 : 0);
      return { anime, theme, explicitSeason, expectedSeason };
    }
    return null;
  };

  interface WikiSearchResp {
    query?: { search?: Array<{ pageid?: number; title?: string; snippet?: string }> };
  }
  interface WikiSinglePageResp {
    query?: {
      pages?: Record<
        string,
        {
          missing?: string;
          title?: string;
          extract?: string;
          pageprops?: { disambiguation?: string };
          langlinks?: Array<{ lang: string; '*': string }>;
        }
      >;
    };
  }

  const isDisambigPage = (pg: {
    title?: string;
    extract?: string;
    pageprops?: { disambiguation?: string };
  }): boolean => {
    if (pg.pageprops?.disambiguation !== undefined) return true;
    const lead = (pg.extract ?? '').slice(0, 260);
    return /曖昧さ回避|以下の項目|を指す。|の一覧/.test(lead);
  };

  let baseHit: BaseTieUp | null = null;

  // Fetch exact song page (with disambiguation flag!) AND song+artist search results in parallel (~180ms)
  const directTitles = Array.from(new Set([rawSongTrimmed, cleanTitle])).join('|');
  const [directPageData, snipData] = await Promise.all([
    httpsGetJson<WikiSinglePageResp>(
      `https://ja.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(
        directTitles
      )}&redirects=1&prop=extracts|pageprops&explaintext=1&exchars=1600&format=json`,
      2200
    ),
    httpsGetJson<WikiSearchResp>(
      `https://ja.wikipedia.org/w/api.php?action=query&list=search&srlimit=6&format=json&srsearch=${encodeURIComponent(
        `${cleanTitle} ${cleanArtist}`
      )}`,
      2500
    ),
  ]);

  const hits = snipData?.query?.search ?? [];

  // Priority 1: Dedicated disambiguated song+artist page in search (e.g. "INNOCENCE (藍井エイルの曲)", "流星 (藍井エイルの曲)")!
  const exactArtistSongPage = hits.find(
    (h) => h.pageid && h.title && containsSong(h.title) && containsArtist(h.title)
  );
  if (exactArtistSongPage?.pageid) {
    const pageData = await httpsGetJson<WikiSinglePageResp>(
      `https://ja.wikipedia.org/w/api.php?action=query&pageids=${exactArtistSongPage.pageid}&prop=extracts|pageprops&explaintext=1&exchars=1800&format=json`,
      2400
    );
    const pg = Object.values(pageData?.query?.pages ?? {})[0];
    if (pg?.extract && !isDisambigPage(pg)) {
      baseHit = parseTieUpFromText(pg.extract);
    }
  }

  // Priority 2: Direct exact-title article ONLY if NOT a disambiguation page AND lead (first 400 chars) mentions artist!
  if (!baseHit) {
    for (const pg of Object.values(directPageData?.query?.pages ?? {})) {
      if (pg.missing !== undefined || !pg.extract) continue;
      if (isDisambigPage(pg)) continue;
      const lead = pg.extract.slice(0, 420);
      if (!containsArtist(lead)) continue;
      const parsed = parseTieUpFromText(pg.extract);
      if (parsed) {
        baseHit = parsed;
        break;
      }
    }
  }

  // Priority 3: Other song-titled search result (e.g. "コネクト (曲)", "紅蓮華 (曲)") whose non-disambig lead mentions artist!
  if (!baseHit) {
    const otherSongPage = hits.find(
      (h) =>
        h.pageid &&
        h.title &&
        h.pageid !== exactArtistSongPage?.pageid &&
        containsSong(h.title) &&
        (!h.snippet || containsArtist(h.snippet))
    );
    if (otherSongPage?.pageid) {
      const pageData = await httpsGetJson<WikiSinglePageResp>(
        `https://ja.wikipedia.org/w/api.php?action=query&pageids=${otherSongPage.pageid}&prop=extracts|pageprops&explaintext=1&exchars=1800&format=json`,
        2400
      );
      const pg = Object.values(pageData?.query?.pages ?? {})[0];
      if (pg?.extract && !isDisambigPage(pg) && containsArtist(pg.extract.slice(0, 480))) {
        baseHit = parseTieUpFromText(pg.extract);
      }
    }
  }

  // Priority 4: Tightly-scoped snippet fallback (song & anime MUST appear within 65 chars of each other,
  // preventing multi-song discography/agency pages like "ハイキックエンタテインメント" from grabbing another song's anime!)
  if (!baseHit) {
    for (const h of hits) {
      const pgTitle = (h.title ?? '').trim();
      if (
        /エンタテインメント|プロダクション|レコード|事務所|ディスコグラフィ|の作品|シングル|アルバム|一覧|曖昧さ回避/.test(
          pgTitle
        )
      ) {
        continue;
      }
      const snip = (h.snippet ?? '').replace(/<[^>]+>/g, '');
      const sentences = snip.split(/[。\n・]+/);
      const matchingSentence = sentences.find(
        (s) => s.length <= 140 && containsSong(s) && containsArtist(s)
      );
      if (matchingSentence) {
        const parsed = parseTieUpFromText(matchingSentence);
        if (parsed) {
          baseHit = parsed;
          break;
        }
      }
      if (
        pgTitle.length >= 2 &&
        containsSong(snip) &&
        containsArtist(snip) &&
        /オープニング|エンディング|主題歌|挿入歌|\bOP\b|\bED\b/i.test(snip) &&
        !containsSong(pgTitle) &&
        !containsArtist(pgTitle)
      ) {
        const anime = pgTitle.replace(/\s*\(.*?\)$/, '').trim();
        const theme: 'OP' | 'ED' | '' = /エンディング|\bED\b/i.test(snip)
          ? 'ED'
          : /オープニング|\bOP\b/i.test(snip)
          ? 'OP'
          : '';
        const explicitSeason = detectExplicitSeasonFromTitle(snip);
        const expectedSeason =
          explicitSeason || (theme && !hasSequelMarkerInAnimeTitle(anime) ? 1 : 0);
        baseHit = { anime, theme, explicitSeason, expectedSeason };
        break;
      }
    }
  }

  // Resolve EN/ZH anime titles + EN artist name in ONE single `langlinks` HTTP request!
  let animeEn = '';
  let animeZh = '';
  let artistEn = '';
  const animeTitles: string[] = [];
  if (baseHit?.anime) {
    const baseLookupTitle = baseHit.anime
      .replace(/\?\?$/, '?')
      .replace(/♪♪$/, '')
      .replace(/\s*第\d期$/, '')
      .trim();
    animeTitles.push(baseHit.anime);
    if (baseLookupTitle !== baseHit.anime) animeTitles.push(baseLookupTitle);
  }
  const artistLookup = hasCjkOrKana(rawArtistFirst) ? rawArtistFirst : '';
  const allTitles = Array.from(
    new Set([...animeTitles, ...(artistLookup ? [artistLookup] : [])])
  );

  if (allTitles.length > 0) {
    const llData = await httpsGetJson<WikiSinglePageResp>(
      `https://ja.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(
        allTitles.join('|')
      )}&redirects=1&prop=langlinks&lllimit=120&format=json`,
      2200
    );
    for (const pg of Object.values(llData?.query?.pages ?? {})) {
      const pgTitle = (pg.title ?? '').trim();
      const isArtistPg =
        Boolean(artistLookup) &&
        (pgTitle === artistLookup || containsArtist(pgTitle)) &&
        (!baseHit?.anime || !pgTitle.includes(baseHit.anime));
      for (const ll of pg.langlinks ?? []) {
        const cleanVal = ll['*'].replace(/\s*\(.*?\)$/, '').trim();
        if (isArtistPg) {
          if (ll.lang === 'en' && !artistEn) artistEn = cleanVal;
        } else {
          if (ll.lang === 'en' && !animeEn) animeEn = cleanVal;
          if (ll.lang === 'zh' && !animeZh) animeZh = toSimplifiedZh(cleanVal);
        }
      }
    }
  }

  return {
    anime: baseHit?.anime ?? '',
    theme: baseHit?.theme ?? '',
    explicitSeason: baseHit?.explicitSeason ?? 0,
    expectedSeason: baseHit?.expectedSeason ?? 0,
    animeEn,
    animeZh,
    artistEn,
  };
}

function extractContextTokens(
  songTitle: string,
  artist: string,
  album = '',
  animeTitle = '',
  animeEn = '',
  animeZh = '',
  artistEn = ''
): {
  primaryArtist: string;
  workHint: string;
  tokens: string[];
} {
  const songNorm = stripDecorativeSymbols(songTitle).toLowerCase();
  const songCompact = songNorm.replace(/\s+/g, '');
  const isSameAsSong = (val: string) => {
    const v = stripDecorativeSymbols(val).toLowerCase();
    const vc = v.replace(/\s+/g, '');
    if (!vc || !songCompact) return false;
    return vc === songCompact || songCompact.includes(vc) || vc.includes(songCompact);
  };

  // Extract anime name embedded in Japanese single/character-song albums:
  // 1) Quoted anime title: "「空色ユーティリティ」キャラクターソング・ミニアルバム", "TVアニメ「やがて君になる」エンディングテーマ「hectopascal」"
  // 2) Prefix before theme keyword: "ゆるゆり♪♪オープニングテーマ いぇす!ゆゆゆ☆ゆるゆり♪♪"
  const cleanAlbumRaw = album.normalize('NFKC').trim();
  const quotedWorks = Array.from(cleanAlbumRaw.matchAll(/[「『]([^」』]{2,40})[」』]/g))
    .map((m) => stripDecorativeSymbols(m[1] ?? ''))
    .filter(
      (w) =>
        w.length >= 2 &&
        !isSameAsSong(w) &&
        !/^(?:シングル|アルバム|ミニアルバム|サウンドトラック|キャラクターソング|オリジナルサウンドトラック|ベスト)$/i.test(
          w
        )
    );
  const albumThemeMatch =
    /^(?:TVアニメ|アニメ|映画|劇場版)?\s*(.{2,35}?)\s*(?:オープニングテーマ|エンディングテーマ|主題歌|挿入歌|OPテーマ|EDテーマ|キャラクターソング|ミニアルバム|オリジナルサウンドトラック|サウンドトラック)/i.exec(
      cleanAlbumRaw
    );
  const albumExtractedWork =
    quotedWorks[0] ||
    (albumThemeMatch?.[1]
      ? stripDecorativeSymbols(albumThemeMatch[1]).replace(/^(?:TVアニメ|アニメ)\s*/i, '').trim()
      : '');

  const cleanAlbum = stripDecorativeSymbols(
    cleanAlbumRaw
      .replace(/【[^】]*】/g, ' ')
      .replace(
        /(?:キャラクターソング|ミニアルバム|オリジナルサウンドトラック|サウンドトラック|テーマソング|オープニングテーマ|エンディングテーマ|主題歌|挿入歌|ベストアルバム|アルバム|シングル)/g,
        ' '
      )
      .replace(/\s*[-–—]\s*(?:EP|Single|Album|Original Soundtrack|OST)$/i, '')
      .replace(/\((?:TV Size|Short Ver\.?|Single|EP)\)/gi, '')
      .trim()
  );

  // Split multi-artist & CV strings like "yuigot, 超かぐや姫! & 月見ヤチヨ(cv.早見沙織)"
  // Also normalize decorative symbols (e.g. "七森中☆ごらく部" -> ["七森中 ごらく部", "七森中", "ごらく部"])
  const artistParts = artist
    .split(/[,&、＆\/]|feat\.?|ft\.?|with/i)
    .flatMap((part) => {
      const m = /^(.+?)\s*[\(（]\s*(?:cv\.?|CV\.?)\s*([^\)）]+)[\)）]$/i.exec(part.trim());
      if (m) return [m[1].trim(), m[2].trim()];
      return [part.trim()];
    })
    .flatMap((p) => {
      const cleaned = stripDecorativeSymbols(p);
      const sub = cleaned.split(' ').filter((w) => w.length >= 2);
      return [cleaned, cleaned.replace(/\s+/g, ''), ...sub];
    })
    .filter((p) => p.length >= 2 && !isSameAsSong(p));

  const albumWorkCandidate =
    albumExtractedWork.length >= 2 && !isSameAsSong(albumExtractedWork)
      ? albumExtractedWork
      : cleanAlbum.length >= 2 &&
        !isSameAsSong(cleanAlbum) &&
        !album.includes('/') &&
        !/^(?:single|album|ep|best|greatest\s*hits)$/i.test(cleanAlbum)
      ? cleanAlbum
      : '';

  const primaryArtist = stripDecorativeSymbols(
    (artist.split(/[,&、＆]|feat\.?|ft\.?/i)[0] ?? '')
      .replace(/[\(（]\s*(?:cv\.?|CV\.?)[^\)）]*[\)）]/gi, '')
      .trim()
  );

  // Prefer explicit anime tie-up stated directly in Shazam's album metadata (e.g.
  // "TVアニメ「やがて君になる」エンディングテーマ「hectopascal」" or "「空色ユーティリティ」キャラクターソング")
  // over fuzzy Wikipedia guesses — while ALWAYS keeping BOTH in contextTokens!
  const explicitAlbumAnime =
    albumExtractedWork.length >= 2 &&
    !isSameAsSong(albumExtractedWork) &&
    /(?:TVアニメ|アニメ|映画|劇場版|オープニングテーマ|エンディングテーマ|主題歌|挿入歌|OPテーマ|EDテーマ|キャラクターソング)/i.test(
      cleanAlbumRaw
    )
      ? albumExtractedWork
      : '';
  const rawWork = explicitAlbumAnime || stripDecorativeSymbols(animeTitle) || albumWorkCandidate;
  const workHint =
    rawWork &&
    !isSameAsSong(rawWork) &&
    rawWork.toLowerCase() !== primaryArtist.toLowerCase()
      ? rawWork
      : '';

  const extraAnimeTokens = [workHint, albumExtractedWork, stripDecorativeSymbols(animeTitle)]
    .filter((w) => w && w.length >= 2 && !isSameAsSong(w))
    .flatMap((w) => [
      w,
      w.replace(/\s+/g, ''),
      ...w.split(/\s+/).filter((sub) => sub.length >= 3 && !isSameAsSong(sub)),
    ]);

  // Derive 3+ letter English acronym for multi-word anime titles (e.g. "Sword Art Online" -> "sao")
  const enWords = stripDecorativeSymbols(animeEn)
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  const enAcronym =
    enWords.length >= 3 && enWords.length <= 5
      ? enWords.map((w) => w[0]).join('').toLowerCase()
      : '';

  const extraLocalizedAnime = [animeEn, animeZh, artistEn, ...(enAcronym.length >= 3 ? [enAcronym] : [])]
    .map((s) => stripDecorativeSymbols(s))
    .filter((s) => s.length >= 2 && !isSameAsSong(s))
    .flatMap((s) => [s, s.replace(/\s+/g, '')]);

  const allTokens = [...artistParts, ...extraAnimeTokens, ...extraLocalizedAnime]
    .map((t) => stripDecorativeSymbols(t).toLowerCase())
    .filter((t) => t.length >= 2 && !isSameAsSong(t));

  return {
    primaryArtist,
    workHint,
    tokens: Array.from(new Set(allTokens)),
  };
}

function scoreAnisongCandidate(
  songTitle: string,
  artist: string,
  title: string,
  channel: string,
  tags: string,
  duration: number,
  contextTokens: string[] = [],
  expectedSeason = 0,
  romajiAlias = '',
  artistEn = ''
): { tier: AnisongTier; isOfficial: boolean; score: number; isRelated: boolean } {
  const text = `${title} ${channel} ${tags}`;
  const textNorm = stripDecorativeSymbols(text).toLowerCase();
  const textCompact = textNorm.replace(/\s+/g, '');
  const isUnofficial = UNOFFICIAL_OR_FAKE_REGEX.test(text) || /(?:op|ed)風/i.test(title);
  const artistNorm = stripDecorativeSymbols(artist).toLowerCase();
  const artistEnNorm = stripDecorativeSymbols(artistEn).toLowerCase();
  const channelNorm = stripDecorativeSymbols(channel).toLowerCase();
  const isTopicChannel = /\s-\s*Topic$/i.test(channel.trim());
  const matchesArtistName = (a: string) =>
    a.length >= 3 &&
    !isTopicChannel &&
    (channelNorm === a ||
      channelNorm.startsWith(`${a} and `) ||
      channelNorm === `${a} official` ||
      channelNorm === `${a} official youtube channel` ||
      channelNorm === `${a}公式`);
  const artistMatchChannel = matchesArtistName(artistNorm) || matchesArtistName(artistEnNorm);
  // Official badge ONLY if the uploader channel itself is an official publisher/artist video channel
  // (NEVER grant "公式" to auto-generated YouTube "- Topic" static album-cover audio tracks!)
  const isOfficial =
    !isUnofficial &&
    !isTopicChannel &&
    (OFFICIAL_CHANNEL_REGEX.test(channel) || artistMatchChannel);
  const is25D = LIVE_25D_FRANCHISE_REGEX.test(
    `${songTitle} ${artist} ${artistEn} ${contextTokens.join(' ')} ${text}`
  );
  const relevance = computeTitleRelevance(songTitle, title, romajiAlias);

  // Reject wrong-season OP/ED videos (e.g. Season 2/3/5 ED when the recognized song is Season 1 ED!)
  const vidSeason = detectExplicitSeasonFromTitle(title);
  if (
    expectedSeason > 0 &&
    vidSeason > 0 &&
    vidSeason !== expectedSeason &&
    relevance <= 0
  ) {
    return { tier: 'VIDEO', isOfficial, score: -999, isRelated: false };
  }

  const matchedContextCount = contextTokens.filter((tok) => {
    if (tok.length <= 3 && /^[a-z0-9]+$/.test(tok)) {
      return new RegExp(`\\b${tok}\\b`, 'i').test(textNorm);
    }
    return textNorm.includes(tok) || textCompact.includes(tok.replace(/\s+/g, ''));
  }).length;
  const artistInText =
    (artistNorm.length >= 2 &&
      (textNorm.includes(artistNorm) ||
        textCompact.includes(artistNorm.replace(/\s+/g, '')))) ||
    (artistEnNorm.length >= 3 && textNorm.includes(artistEnNorm)) ||
    matchedContextCount > 0;

  // Reject ultra-short YouTube Shorts / CM teasers (<35s) and ultra-long full concert archives (>20 min)
  if ((duration > 0 && duration < 35) || duration > 1200) {
    return { tier: 'VIDEO', isOfficial, score: -999, isRelated: false };
  }

  // Reject cover performances by a DIFFERENT artist (e.g. "【LIVE映像】CANDY TUNE「レイドバックジャーニー」"
  // uploaded by "CANDY TUNE_公式" when the real artist is "キミのね"):
  // If another artist's channel/title credits `<OtherArtist>「<Song>」` while mentioning NEITHER our artist NOR our anime!
  const otherArtistCoverPattern =
    /(?:^|[\s】\]])\s*([A-Za-z0-9\u3040-\u30ff\u4e00-\u9fff][A-Za-z0-9\u3040-\u30ff\u4e00-\u9fff\s.&_-]{1,28}?)\s*[「『]/.exec(
      title.normalize('NFKC')
    );
  const creditedOtherArtist =
    otherArtistCoverPattern?.[1] &&
    !/^(?:tvアニメ|アニメ|映画|劇場版|公式|mv|live|ncop|nced|op|ed|主題歌|挿入歌|オープニング|エンディング)$/i.test(
      otherArtistCoverPattern[1].trim()
    ) &&
    !artistInText;
  if (creditedOtherArtist && contextTokens.length > 0) {
    return { tier: 'VIDEO', isOfficial: false, score: -999, isRelated: false };
  }
  const cleanNeedle = stripDecorativeSymbols(songTitle).replace(/\s+/g, '');
  const needleHasCjk = hasCjkOrKana(cleanNeedle);
  const asciiWordCount = stripDecorativeSymbols(songTitle)
    .split(/\s+/)
    .filter(Boolean).length;
  // Require artist/anime disambiguation for short/generic titles:
  // - <=4 CJK chars (e.g. "炎"/"流星"/"アイドル"/"コネクト")
  // - Pure ASCII titles that are <=14 compact chars OR <=2 words (e.g. "First Step"/"INNOCENCE"/"Blue Bird")
  const isShortOrGenericTitle = needleHasCjk
    ? cleanNeedle.length <= 4
    : cleanNeedle.length <= 14 || asciiWordCount <= 2;
  const isRelated =
    isShortOrGenericTitle && contextTokens.length > 0
      ? relevance > 0 && artistInText
      : relevance > 0;

  let tier: AnisongTier = 'VIDEO';
  let score = 20 + relevance + matchedContextCount * 35;

  const isTopicOrStaticAudio =
    /\s-\s*Topic$/i.test(channel.trim()) ||
    /【Disc\s*\d+】|\bM0?\d[：:]/i.test(title) ||
    /[\(\[【（]\s*audio\s*[\)\]】）]/i.test(title) ||
    /[～~][^～~]{1,16}(?:version|ver\.?)[～~]/i.test(title) ||
    /\b(?:hi-?res|flac|96\s*khz|48\s*khz|24\s*bit|dsd|alac)\b/i.test(title);

  const isAmv = /\bamv\b/i.test(text);
  const isMad = /\bmad\b|混剪|静止画mad/i.test(text);
  const isCreditless =
    !isUnofficial &&
    !isMad &&
    !isAmv &&
    !isTopicOrStaticAudio &&
    /ノンクレジット|ノンテロップ|ノンタイトル|creditless|non-?credit|non-?telop|\b(?:ncop|nced)\b|无字幕\s*(?:op|ed)|纯净\s*(?:op|ed)/i.test(
      text
    );
  const isFakeLive =
    /live風|ライブ風|ライブ配信|生配信|生放送|best\s*live!?\s*collection/i.test(title);
  const isLive =
    !isUnofficial &&
    !isFakeLive &&
    !isTopicOrStaticAudio &&
    (/\b(?:\d+(?:st|nd|rd|th)|final|first|extra|unit|count\s*down|dream|shiny|sparkling|special|arena|dome|world|asia)\s*[☆★・\s]*(?:love\s*live|live|event|tour|concert)\b/i.test(
      text
    ) ||
      /(?<!love\s*)(?<!love)\blive\b(?!\s*action)/i.test(title) ||
      /\b(?:concert|tour|fes|festival|animelo|anisama|asl\s*\d{2,4}|lisani|budokan|first\s*take)\b|ライブ映像|ライブ版|ライブステージ|ライブシーン|(?<!ラブ)ライブ|ライヴ|コンサート|ツアー|ドーム|アリーナ|武道館|幕張|横アリ|さいたまスーパーアリーナ|ベルーナドーム|メットライフドーム|東京ドーム|京セラドーム|富士急|ファンミ|フェス|アニサマ|リスアニ|演唱会|现场|现场版|公演|千秋楽|単独|\d+(?:st|nd|rd|th)\s*[☆★・\s]*(?:ライブ|公演)/i.test(
        text
      ));
  const isOpEd =
    !isUnofficial &&
    !isAmv &&
    !isMad &&
    !isTopicOrStaticAudio &&
    /\b(?:op\d*|ed\d*|opening(?:\s*movie)?|ending(?:\s*movie)?|insert\s*song)\b|主題歌|挿入歌|劇中歌|插入曲|插入歌|插曲|片头曲|片尾曲|オープニング|エンディング/i.test(
      text
    );
  const isOfficialMv =
    !isUnofficial &&
    !isAmv &&
    !isMad &&
    !isTopicOrStaticAudio &&
    /\b(?:mv|music\s*video)\b|公式mv|官方mv|アニメーションmv|アニメmv/i.test(text);
  const isPv =
    !isUnofficial &&
    !isTopicOrStaticAudio &&
    /\b(?:pv|trailer)\b|予告|预告|ティザー|动画pv|本pv/i.test(text);

  const isTvSize = duration >= 72 && duration <= 118;

  if (isUnofficial) {
    tier = 'MAD';
    score -= 40;
  } else if (isCreditless) {
    tier = 'NCOP/NCED';
    score += 195;
  } else if (isLive && !isTvSize) {
    // Real concert cut (even if title also says OP/ED/Insert!):
    // For 2.5D franchises (Love Live / BanG Dream / Uma Musume / iM@S / etc.), real Live concert cuts
    // rank right behind official NCOP/NCED & animated OP/ED/MV, and ahead of duplicate fan reuploads!
    tier = 'LIVE';
    score += is25D ? 205 : 120;
  } else if (isOpEd) {
    tier = 'OP/ED';
    score += 155;
  } else if (isOfficialMv) {
    tier = 'PV';
    score += 165;
  } else if (isLive) {
    tier = 'LIVE';
    score += is25D ? 195 : 112;
  } else if (isPv) {
    tier = 'PV';
    score += 110;
  } else if (isMad || isAmv) {
    tier = 'MAD';
    score += isAmv && !isMad ? 42 : 35;
  }

  if (isOfficial) {
    score += 48;
  }

  // Detect character-specific / solo / special-edition variants (e.g. "霞特别版", "雫特别版", "歩夢特別版", "Solo ver.")
  // when the user's recognized song itself is NOT asking for a special/solo version.
  const songAsksSpecial = /特别版|特別版|solo\s*ver|ソロ|ver\.?/i.test(songTitle);
  const isSpecialVariant =
    !songAsksSpecial &&
    /(?:特别版|特別版|キャラ\s*ver\.?|ソロ\s*ver\.?|\bsolo\s*ver\.?|[\u3040-\u30ff\u4e00-\u9fff]{1,6}\s*(?:特别版|特別版|ver\.?)|[\(\[【（\/]\s*(?:[a-z]+\s+)?solo\s*[\)\]】）\/])/i.test(
      title.normalize('NFKC')
    );

  // Demote character-specific / solo variants below the original full-cast version!
  if (isSpecialVariant) {
    score -= 85;
  }

  // Hard-demote static album-art audio tracks (- Topic / Disc1 M01 / Hi-Res audio rips) below animated VJ videos
  if (isTopicOrStaticAudio) {
    score -= 220;
  }

  // Demote pure lyric / full-length static-wallpaper fan uploads
  if (
    (/\blyrics?\b|歌詞|歌词|中日字幕|完整版/i.test(title) || /\bfull\b/i.test(title)) &&
    !isOfficial &&
    !isCreditless &&
    !isLive &&
    duration > 150
  ) {
    score -= 90;
  }

  // Real Anime OP/ED animations are TV-size (~1:20 - 1:50).
  // Long 3:30+ uploads labeled "OP Full" are almost always static wallpaper / audio visualizers!
  const isOpFullAudio =
    (tier === 'OP/ED' || tier === 'NCOP/NCED') &&
    duration > 145 &&
    /\bfull\b/i.test(title) &&
    !isOfficial &&
    !isLive;

  if ((tier === 'OP/ED' || tier === 'NCOP/NCED') && isTvSize) {
    score += 95;
  } else if (tier === 'LIVE' && duration >= 90 && duration <= 540) {
    score += is25D ? 38 : 15;
  } else if (isOpFullAudio) {
    score -= 105;
  } else if ((tier === 'OP/ED' || tier === 'NCOP/NCED') && duration > 155 && !isOfficial) {
    score -= 65;
  } else if (duration >= 45 && duration <= 360) {
    score += 10;
  } else if (duration > 600) {
    score -= 15;
  }

  return { tier, isOfficial, score, isRelated };
}

function hasCjkOrKana(text: string): boolean {
  return /[\u3040-\u30ff\u3400-\u9fff]/.test(text);
}

/**
 * Extracts likely anime title + theme type (OP/ED) from Stage 1 video titles,
 * supporting both native Japanese/Chinese titles (e.g., "TVアニメ『亜人』OP", "【亜人】OP")
 * and English titles (e.g., "[Ajin Opening]").
 */
function extractAnimeHintFromTitles(
  titles: string[],
  songTitle: string
): { anime: string; theme: 'OP' | 'ED' } | null {
  const songLower = songTitle.toLowerCase();
  const patterns: RegExp[] = [
    /(?:TVアニメ|アニメ|动画)\s*[『「【]([^』」】]{2,32})[』」】][^|\n]{0,20}(OP\d*|ED\d*|オープニング|エンディング|主題歌|Opening|Ending)/i,
    /[『「【\[（\(]([^』」】\]）\)]{2,36}?)\s*(?:[』」】\]）\)])?\s+(OP\d*|ED\d*|オープニング|エンディング|Opening\s*\d*|Ending\s*\d*)/i,
    /[\[\(【「]([^\]\)】」]{2,40}?)\s+(OP\d*|ED\d*|Opening\s*\d*|Ending\s*\d*)[\]\)】」]/i,
    /^([^|\-–—~\/\[\(]{2,35}?)\s+(OP\d*|ED\d*|オープニング|エンディング|Opening\s*\d*|Ending\s*\d*)\b/i,
  ];

  for (const rawTitle of titles) {
    for (const re of patterns) {
      const m = re.exec(rawTitle);
      if (m?.[1] && m?.[2]) {
        const candidateAnime = m[1]
          .replace(/\(.*?\)|（.*?）/g, ' ')
          .replace(/^(?:TVアニメ|アニメ|动画|番剧)\s*/i, '')
          .replace(/\s+/g, ' ')
          .trim();
        if (
          candidateAnime.length >= 2 &&
          !songLower.includes(candidateAnime.toLowerCase()) &&
          !candidateAnime.toLowerCase().includes(songLower)
        ) {
          const theme = /ed|ending|エンディング/i.test(m[2]) ? 'ED' : 'OP';
          return { anime: candidateAnime, theme };
        }
      }
    }
  }
  return null;
}

interface YtSearchEntry {
  id?: string;
  title?: string;
  webpage_url?: string;
  duration?: number;
  channel?: string;
  uploader?: string;
  thumbnails?: Array<{ url?: string }>;
  thumbnail?: string;
}

function extractJsonObjectAfterMarker(html: string, markers: string[]): string | null {
  for (const marker of markers) {
    const idx = html.indexOf(marker);
    if (idx < 0) continue;
    const start = html.indexOf('{', idx + marker.length);
    if (start < 0) continue;

    let depth = 0;
    let inStr = false;
    let escaped = false;
    for (let i = start; i < html.length; i++) {
      const ch = html[i];
      if (inStr) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inStr = false;
        }
        continue;
      }
      if (ch === '"') {
        inStr = true;
      } else if (ch === '{') {
        depth++;
      } else if (ch === '}') {
        depth--;
        if (depth === 0) {
          return html.slice(start, i + 1);
        }
      }
    }
  }
  return null;
}

function collectYtVideoRenderers(
  node: unknown,
  out: YtSearchEntry[],
  limit: number
): void {
  if (!node || typeof node !== 'object' || out.length >= limit) return;
  if (Array.isArray(node)) {
    for (const item of node) {
      if (out.length >= limit) break;
      collectYtVideoRenderers(item, out, limit);
    }
    return;
  }

  const obj = node as Record<string, unknown>;
  if (obj.videoRenderer && typeof obj.videoRenderer === 'object') {
    const vr = obj.videoRenderer as {
      videoId?: string;
      title?: { runs?: Array<{ text?: string }>; simpleText?: string };
      ownerText?: { runs?: Array<{ text?: string }> };
      longBylineText?: { runs?: Array<{ text?: string }> };
      lengthText?: { simpleText?: string };
      thumbnail?: { thumbnails?: Array<{ url?: string }> };
    };
    if (vr.videoId) {
      const titleText =
        vr.title?.runs?.map((r) => r.text ?? '').join('') ||
        vr.title?.simpleText ||
        '';
      const channelText =
        vr.ownerText?.runs?.[0]?.text ||
        vr.longBylineText?.runs?.[0]?.text ||
        '';
      const durationSec = parseBiliDuration(vr.lengthText?.simpleText);
      const thumbs = vr.thumbnail?.thumbnails ?? [];
      // Prefer compact 320x180 mqdefault thumbnail (~12 KB) for w-28 preview cards
      // so 10 simultaneous image decodes never hitch live GPU video playback
      const compactThumb = `https://i.ytimg.com/vi/${vr.videoId}/mqdefault.jpg`;
      out.push({
        id: vr.videoId,
        title: titleText,
        webpage_url: `https://www.youtube.com/watch?v=${vr.videoId}`,
        duration: durationSec,
        channel: channelText,
        uploader: channelText,
        thumbnail: compactThumb,
        thumbnails: thumbs,
      });
    }
    return;
  }

  for (const val of Object.values(obj)) {
    if (out.length >= limit) break;
    if (val && typeof val === 'object') {
      collectYtVideoRenderers(val, out, limit);
    }
  }
}

/**
 * Primary ultra-lightweight YouTube Innertube JSON search (~450KB pure JSON vs 1.5MB HTML,
 * zero HTML scanning, ~2ms parse, automatically inherits Windows System Proxy via Electron net).
 */
async function runYtSearchInnertube(
  query: string,
  limit: number
): Promise<YtSearchEntry[]> {
  const payload = JSON.stringify({
    context: {
      client: {
        clientName: 'WEB',
        clientVersion: '2.20241201.00.00',
        hl: 'ja',
        gl: 'JP',
      },
    },
    query,
  });

  const { status, text } = await httpRequestText(
    'https://www.youtube.com/youtubei/v1/search?prettyPrint=false',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': DEFAULT_UA,
        'Accept-Language': 'ja,zh-CN;q=0.9,en;q=0.8',
      },
      body: payload,
      timeoutMs: 5500,
      maxBytes: 2_500_000,
    }
  );

  if ((status && status >= 400) || !text) return [];

  try {
    const parsed = JSON.parse(text) as unknown;
    const entries: YtSearchEntry[] = [];
    collectYtVideoRenderers(parsed, entries, limit);
    return entries;
  } catch {
    return [];
  }
}

/**
 * Secondary zero-process HTTPS YouTube HTML search fallback (respects Windows System Proxy).
 */
async function runYtSearchNative(
  query: string,
  limit: number
): Promise<YtSearchEntry[]> {
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(
    query
  )}&hl=ja&gl=JP`;

  const { status, text: html } = await httpRequestText(url, {
    method: 'GET',
    headers: {
      'User-Agent': DEFAULT_UA,
      'Accept-Language': 'ja,zh-CN;q=0.9,en;q=0.8',
      Cookie: 'CONSENT=YES+cb; SOCS=CAI',
    },
    timeoutMs: 6000,
    maxBytes: 3_500_000,
  });

  if ((status && status >= 400) || !html) return [];
  const rawJson = extractJsonObjectAfterMarker(html, [
    'var ytInitialData = ',
    'window["ytInitialData"] = ',
    'ytInitialData = ',
  ]);
  if (!rawJson) return [];

  try {
    const parsed = JSON.parse(rawJson) as unknown;
    const entries: YtSearchEntry[] = [];
    collectYtVideoRenderers(parsed, entries, limit);
    return entries;
  } catch {
    return [];
  }
}

// Concurrency-1 queue for yt-dlp fallback so multiple PyInstaller binaries never unpack simultaneously
let ytDlpFallbackQueue: Promise<void> = Promise.resolve();

async function runYtDlpSearchFallback(
  query: string,
  limit: number,
  cookieAuth?: CookieAuthConfig
): Promise<YtSearchEntry[]> {
  let release!: () => void;
  const prev = ytDlpFallbackQueue;
  ytDlpFallbackQueue = new Promise<void>((r) => {
    release = r;
  });
  await prev;

  try {
    const ytDlp = findYtDlpBinary();
    const args = [
      '--flat-playlist',
      '--dump-single-json',
      '--no-warnings',
      '--skip-download',
    ];

    if (cookieAuth?.mode === 'browser' && cookieAuth.browser) {
      args.push('--cookies-from-browser', cookieAuth.browser);
    } else if (
      cookieAuth?.mode === 'file' &&
      cookieAuth.cookiesFilePath &&
      fs.existsSync(cookieAuth.cookiesFilePath)
    ) {
      args.push('--cookies', cookieAuth.cookiesFilePath);
    }

    args.push(`ytsearch${limit}:${query}`);

    return await new Promise<YtSearchEntry[]>((resolve) => {
      const proc = spawn(ytDlp, args, {
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
      });
      lowerProcessPriority(proc.pid);
      let stdout = '';
      const timer = setTimeout(() => {
        if (!proc.killed) proc.kill('SIGTERM');
        resolve([]);
      }, 12000);
      proc.stdout.on('data', (d: Buffer) => {
        stdout += d.toString('utf8');
      });
      proc.on('error', () => {
        clearTimeout(timer);
        resolve([]);
      });
      proc.on('close', () => {
        clearTimeout(timer);
        try {
          const parsed = JSON.parse(stdout) as { entries?: YtSearchEntry[] };
          resolve(parsed.entries ?? []);
        } catch {
          resolve([]);
        }
      });
    });
  } finally {
    release();
  }
}

async function runYtSearch(
  query: string,
  limit: number,
  cookieAuth?: CookieAuthConfig
): Promise<YtSearchEntry[]> {
  // Primary path: compact Innertube JSON API (~3x smaller than HTML, zero HTML scan, proxy-aware)
  const innertubeEntries = await runYtSearchInnertube(query, limit);
  if (innertubeEntries.length > 0) {
    return innertubeEntries;
  }
  // Secondary path: zero-process HTTPS HTML scrape
  const nativeEntries = await runYtSearchNative(query, limit);
  if (nativeEntries.length > 0) {
    return nativeEntries;
  }
  // Fallback: serialized BELOW_NORMAL priority yt-dlp search
  return runYtDlpSearchFallback(query, limit, cookieAuth);
}

function extractBilibiliCookieHeader(cookieAuth?: CookieAuthConfig): string {
  if (
    cookieAuth?.mode === 'file' &&
    cookieAuth.cookiesFilePath &&
    fs.existsSync(cookieAuth.cookiesFilePath)
  ) {
    try {
      const pairs: string[] = [];
      const lines = fs.readFileSync(cookieAuth.cookiesFilePath, 'utf8').split(/\r?\n/);
      for (const line of lines) {
        const t = line.trim();
        if (!t || t.startsWith('#')) continue;
        const parts = t.split('\t');
        if (parts.length >= 7 && parts[0].toLowerCase().includes('bilibili.com')) {
          pairs.push(`${parts[5]}=${parts.slice(6).join('\t')}`);
        }
      }
      if (pairs.length > 0) return pairs.join('; ');
    } catch {
      // Fallback below
    }
  }
  return '';
}

function parseBiliDuration(dur: string | number | undefined): number {
  if (typeof dur === 'number') return dur;
  if (!dur) return 0;
  const parts = String(dur).split(':').map((n) => Number(n));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

interface BiliSearchItem {
  bvid?: string;
  aid?: number;
  title?: string;
  author?: string;
  pic?: string;
  duration?: string;
  tag?: string;
}

let cachedBiliSpiCookie = '';

async function getBilibiliCookieHeader(cookieAuth?: CookieAuthConfig): Promise<string> {
  const userCookie = extractBilibiliCookieHeader(cookieAuth);
  if (userCookie) return userCookie;
  if (cachedBiliSpiCookie) return cachedBiliSpiCookie;
  try {
    const spi = await httpsGetJson<{ data?: { b_3?: string; b_4?: string } }>(
      'https://api.bilibili.com/x/frontend/finger/spi',
      2000
    );
    if (spi?.data?.b_3) {
      cachedBiliSpiCookie = `buvid3=${spi.data.b_3}${
        spi.data.b_4 ? `; buvid4=${encodeURIComponent(spi.data.b_4)}` : ''
      }`;
      return cachedBiliSpiCookie;
    }
  } catch {
    // Fallback below
  }
  return `buvid3=${crypto.randomUUID().toUpperCase()}infoc`;
}

function toCompactBiliThumb(rawPic: string): string {
  const full = rawPic.startsWith('//')
    ? `https:${rawPic}`
    : rawPic.startsWith('http')
    ? rawPic
    : '';
  if (!full) return '';
  if (full.includes('hdslb.com') && !full.includes('@')) {
    return `${full}@320w_180h_1c.webp`;
  }
  return full;
}

async function runBilibiliSearch(
  query: string,
  cookieAuth?: CookieAuthConfig,
  attempt = 0
): Promise<BiliSearchItem[]> {
  const cookieHeader = await getBilibiliCookieHeader(cookieAuth);
  const url = `https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword=${encodeURIComponent(
    query
  )}&page_size=20`;

  const parsed = await httpsGetJson<{
    code?: number;
    data?: { result?: BiliSearchItem[] };
  }>(url, 6000, {
    'User-Agent': DEFAULT_UA,
    Referer: 'https://www.bilibili.com/',
    Origin: 'https://www.bilibili.com',
    Cookie: cookieHeader,
  });

  const code = parsed?.code ?? -1;
  const items = code === 0 ? parsed?.data?.result ?? [] : [];

  if (code !== 0 && attempt === 0) {
    await new Promise((r) => setTimeout(r, 350));
    return runBilibiliSearch(query, cookieAuth, 1);
  }
  return items;
}

export async function searchAnisongVideos(
  title: string,
  artist: string,
  customQuery?: string,
  cookieAuth?: CookieAuthConfig,
  album = '',
  songSeconds = 0
): Promise<AnisongVideoCandidate[]> {
  const coreTitle = stripSongEditionSuffix(title);
  const cleanTitle = stripDecorativeSymbols(coreTitle || title);
  const cleanCustomQuery = customQuery ? stripDecorativeSymbols(customQuery) : '';
  const romajiAlias = kanaToRomaji(cleanTitle);

  // Disambiguation-proof Wikipedia tie-up + EN/ZH anime & EN artist lookup
  const tieUp =
    !cleanCustomQuery && cleanTitle && artist.trim()
      ? await lookupAnimeTieUpFromWikipedia(coreTitle || title, artist)
      : {
          anime: '',
          animeEn: '',
          animeZh: '',
          artistEn: '',
          theme: '' as const,
          explicitSeason: 0,
          expectedSeason: 0,
        };

  const { primaryArtist, workHint, tokens: contextTokens } = extractContextTokens(
    cleanTitle,
    artist,
    album,
    tieUp.anime,
    tieUp.animeEn,
    tieUp.animeZh,
    tieUp.artistEn
  );

  // Keep full anime title up to 45 chars so multi-series franchises like
  // "ラブライブ 虹ヶ咲学園スクールアイドル同好会" NEVER truncate down to bare "ラブライブ"!
  const GENERIC_ALBUM_WORD =
    /^(?:ミニアルバム|アルバム|シングル|キャラクターソング|サウンドトラック|オリジナルサウンドトラック|ベスト|コレクション|ep|single|album|ost)$/i;
  const workParts = workHint.split(/[\s　]+/).filter((w) => w && !GENERIC_ALBUM_WORD.test(w));
  const cleanedWorkHint = workParts.join(' ').trim();
  const shortWorkPart =
    cleanedWorkHint.length > 45 ? cleanedWorkHint.slice(0, 45).trim() : cleanedWorkHint;
  const workPart =
    shortWorkPart &&
    shortWorkPart.toLowerCase() !== cleanTitle.toLowerCase() &&
    !cleanTitle.toLowerCase().includes(shortWorkPart.toLowerCase())
      ? shortWorkPart
      : '';

  const base =
    cleanCustomQuery ||
    `${cleanTitle} ${workPart} ${primaryArtist}`.replace(/\s+/g, ' ').trim();
  if (!base) return [];

  const relevanceTarget = cleanTitle || base;
  const searchAnchor = `${relevanceTarget} ${workPart} ${primaryArtist}`
    .replace(/\s+/g, ' ')
    .trim();
  const isNativeCjk = hasCjkOrKana(searchAnchor);
  const albumTheme: 'OP' | 'ED' | '' = /エンディングテーマ|EDテーマ/i.test(album)
    ? 'ED'
    : /オープニングテーマ|OPテーマ/i.test(album)
    ? 'OP'
    : '';
  // Prefer explicit album theme (e.g. "エンディングテーマ") over fuzzy Wikipedia theme!
  const detectedTheme = albumTheme || tieUp.theme;
  const themeTag =
    detectedTheme === 'INSERT'
      ? '挿入歌 ライブ'
      : detectedTheme || 'OP ED';
  const biliThemeTag =
    detectedTheme === 'INSERT' ? '插曲' : detectedTheme;
  // ONLY append 第N期 when Wikipedia explicitly stated it (never inject guessed 第1期 into queries!)
  const seasonTagJp = tieUp.explicitSeason > 0 ? `第${tieUp.explicitSeason}期` : '';

  const is25DFranchise = LIVE_25D_FRANCHISE_REGEX.test(
    `${cleanTitle} ${artist} ${album} ${tieUp.anime} ${tieUp.animeEn} ${tieUp.artistEn}`
  );

  // Zero-single-point-of-failure query matrix:
  // - YT 1: ALWAYS pure song + artist + OP/ED (immune to any Wikipedia mismatch!)
  // - YT 2: Anime EN/JP Opening/Ending + Creditless (pulls official English Opening Movies & JP NCOP/NCED!)
  // - YT 3: For 2.5D franchises (Love Live / BanG Dream / Uma Musume / iM@S / etc.) ALWAYS run dedicated
  //         real-life concert LIVE query! Otherwise JP creditless OR Official MV/Live.
  // - BILI 1: Pure song + OP/ED (or Chinese anime + song + OP/ED)
  // - BILI 2: For 2.5D franchises ALWAYS run dedicated Bilibili LIVE / 演唱会 query!
  const ytPureSongOpQuery = `${relevanceTarget} ${primaryArtist} ${themeTag}`
    .replace(/\s+/g, ' ')
    .trim();
  const ytAnimeOpQuery = tieUp.animeEn
    ? `${tieUp.animeEn} ${
        detectedTheme === 'ED'
          ? 'Ending'
          : detectedTheme === 'INSERT'
          ? 'Insert Song Live'
          : 'Opening'
      } ${romajiAlias || relevanceTarget}`
        .replace(/\s+/g, ' ')
        .trim()
    : workPart
    ? `${workPart} ${seasonTagJp} ${relevanceTarget} ${
        detectedTheme === 'INSERT' ? '挿入歌' : isNativeCjk ? 'ノンクレジット' : 'creditless'
      } ${themeTag}`
        .replace(/\s+/g, ' ')
        .trim()
    : `${relevanceTarget} ${primaryArtist} ${
        detectedTheme === 'INSERT' ? '挿入歌' : isNativeCjk ? 'ノンクレジット' : 'creditless'
      } ${themeTag}`
        .replace(/\s+/g, ' ')
        .trim();
  const ytThirdQuery = is25DFranchise
    ? `${relevanceTarget} ${primaryArtist} ライブ LIVE`.replace(/\s+/g, ' ').trim()
    : workPart
    ? `${workPart} ${seasonTagJp} ${relevanceTarget} ${themeTag}`
        .replace(/\s+/g, ' ')
        .trim()
    : isNativeCjk
    ? `${relevanceTarget} ${primaryArtist} 公式 MV ライブ`.replace(/\s+/g, ' ').trim()
    : `${relevanceTarget} ${tieUp.artistEn || primaryArtist} official MV Live`
        .replace(/\s+/g, ' ')
        .trim();

  const biliDirectOpQuery = cleanCustomQuery
    ? cleanCustomQuery
    : tieUp.animeZh
    ? `${tieUp.animeZh} ${relevanceTarget} ${biliThemeTag}`.trim()
    : `${relevanceTarget} ${biliThemeTag}`.trim();
  const biliSecondQuery = is25DFranchise
    ? `${relevanceTarget} ${primaryArtist} live 现场`.replace(/\s+/g, ' ').trim()
    : `${relevanceTarget} ${primaryArtist}`.trim();

  // For a full song in Auto VJ, replace one creditless search with a full
  // performance search. Keep the normal Shazam queries and request count.
  const fullQuery = songSeconds >= 150 ? `${relevanceTarget} ${primaryArtist} full MV` : '';
  const [ytPureOp, ytAnimeOpRes, ytThird, biliDirectOp, biliSecond] =
    await Promise.all([
      runYtSearch(ytPureSongOpQuery, 10, cookieAuth),
      runYtSearch(fullQuery || ytAnimeOpQuery, 10, cookieAuth),
      runYtSearch(ytThirdQuery, 10, cookieAuth),
      runBilibiliSearch(biliDirectOpQuery, cookieAuth),
      runBilibiliSearch(biliSecondQuery, cookieAuth),
    ]);

  const seen = new Set<string>();
  const acceptedIds = new Set<string>();
  const candidates: AnisongVideoCandidate[] = [];
  const topicFallbacks: AnisongVideoCandidate[] = [];

  for (const entry of [...ytPureOp, ...ytAnimeOpRes, ...ytThird]) {
    const id = entry.id;
    if (!id || seen.has(`yt:${id}`)) continue;
    seen.add(`yt:${id}`);

    const vidTitle = decodeHtmlEntities(entry.title ?? 'Untitled');
    const channel = entry.channel ?? entry.uploader ?? '';
    if (isExcludedVideo(vidTitle, channel, '', primaryArtist)) continue;

    const duration = Number(entry.duration ?? 0);
    const url = entry.webpage_url ?? `https://www.youtube.com/watch?v=${id}`;
    const thumbnail = `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;

    const { tier, isOfficial, score, isRelated } = scoreAnisongCandidate(
      relevanceTarget,
      primaryArtist,
      vidTitle,
      channel,
      '',
      duration,
      contextTokens,
      tieUp.expectedSeason,
      romajiAlias,
      tieUp.artistEn
    );
    if (!isRelated) continue;
    const cand: AnisongVideoCandidate = {
      id: `yt:${id}`,
      title: vidTitle,
      url,
      thumbnail,
      duration,
      channel,
      platform: 'youtube',
      tier,
      isOfficial,
      score,
    };
    // Keep auto-generated YouTube "- Topic" static album-art audio tracks OUT of normal VJ results
    // (only fall back to at most 1 Topic track if zero animated/video candidates exist at all!)
    if (/\s-\s*Topic$/i.test(channel.trim())) {
      topicFallbacks.push(cand);
      continue;
    }
    acceptedIds.add(cand.id);
    candidates.push(cand);
  }

  for (const item of [...biliSecond, ...biliDirectOp]) {
    const bvid = item.bvid;
    if (!bvid || seen.has(`bili:${bvid}`)) continue;
    seen.add(`bili:${bvid}`);

    const vidTitle = decodeHtmlEntities((item.title ?? 'Untitled').replace(/<[^>]+>/g, ''));
    const channel = item.author ?? '';
    const tags = item.tag ?? '';
    if (isExcludedVideo(vidTitle, channel, tags, primaryArtist)) continue;

    const duration = parseBiliDuration(item.duration);
    const url = `https://www.bilibili.com/video/${bvid}`;
    const thumbnail = toCompactBiliThumb(item.pic ?? '');

    const { tier, isOfficial, score, isRelated } = scoreAnisongCandidate(
      relevanceTarget,
      primaryArtist,
      vidTitle,
      channel,
      tags,
      duration,
      contextTokens,
      tieUp.expectedSeason,
      romajiAlias,
      tieUp.artistEn
    );
    if (!isRelated) continue;
    acceptedIds.add(`bili:${bvid}`);
    candidates.push({
      id: `bili:${bvid}`,
      title: vidTitle,
      url,
      thumbnail,
      duration,
      channel,
      platform: 'bilibili',
      tier,
      isOfficial,
      score,
    });
  }

  // Stage 2: Official TV-size (1:15–1:58) OP/ED animation rescue!
  // Trigger whenever we haven't yet found an OFFICIAL TV-size NCOP/NCED or OP/ED animation
  // (never let a fan parody or fan reupload block official anime OP/ED discovery!).
  const officialStage1Titles = candidates.filter((c) => c.isOfficial).map((c) => c.title);
  const allStage1Titles = candidates.map((c) => c.title);
  const officialExtractedHint = extractAnimeHintFromTitles(officialStage1Titles, relevanceTarget);
  const extractedHint =
    officialExtractedHint || extractAnimeHintFromTitles(allStage1Titles, relevanceTarget);
  const resolvedWorkForStage2 = officialExtractedHint?.anime || workPart || extractedHint?.anime || '';

  const hasOfficialTvSizeOpEd = candidates.some(
    (c) =>
      c.isOfficial &&
      (c.tier === 'NCOP/NCED' || c.tier === 'OP/ED') &&
      c.duration >= 72 &&
      c.duration <= 118
  );

  if (!hasOfficialTvSizeOpEd && detectedTheme !== 'INSERT') {
    const stage2Anime = resolvedWorkForStage2;
    const stage2Theme: 'OP' | 'ED' =
      officialExtractedHint?.theme ||
      (detectedTheme === 'ED' || detectedTheme === 'OP'
        ? detectedTheme
        : extractedHint?.theme || 'OP');
    const stage2ExpectedSeason =
      detectExplicitSeasonFromTitle(stage2Anime) || tieUp.expectedSeason;

    if (stage2Anime) {
      const animeIsCjk = hasCjkOrKana(stage2Anime);
      const seasonCn = tieUp.explicitSeason > 0 ? `第${tieUp.explicitSeason}季` : '';
      // Query 2A: Official anime OP/ED video WITHOUT forcing song name (many official publisher uploads
      // like "TVアニメ『ゆるキャン△ SEASON３』オープニング映像" omit the song name from the title!)
      const ytStage2OfficialQuery = animeIsCjk
        ? `${stage2Anime} ${seasonTagJp} ${
            stage2Theme === 'ED'
              ? 'ノンクレジット エンディング映像 ED'
              : 'ノンクレジット オープニング映像 OP'
          }`
            .replace(/\s+/g, ' ')
            .trim()
        : `${stage2Anime} ${stage2Theme === 'ED' ? 'Ending NCED creditless' : 'Opening NCOP creditless'}`;
      const biliStage2Query = `${tieUp.animeZh || stage2Anime} ${seasonCn} ${relevanceTarget} ${stage2Theme} 无字幕`
        .replace(/\s+/g, ' ')
        .trim();

      const [ytAnimeOp, biliAnimeOp] = await Promise.all([
        runYtSearch(ytStage2OfficialQuery, 10, cookieAuth),
        runBilibiliSearch(biliStage2Query, cookieAuth),
      ]);

      const matchesStage2Theme = (txt: string) =>
        stage2Theme === 'ED'
          ? /\b(?:ed\d*|nced|ending)\b|エンディング|片尾/i.test(txt)
          : /\b(?:op\d*|ncop|opening)\b|オープニング|片头/i.test(txt);

      for (const entry of ytAnimeOp) {
        const id = entry.id;
        if (!id || acceptedIds.has(`yt:${id}`)) continue;
        const vidTitle = decodeHtmlEntities(entry.title ?? 'Untitled');
        const channel = entry.channel ?? entry.uploader ?? '';
        if (isExcludedVideo(vidTitle, channel, '', primaryArtist)) continue;
        const duration = Number(entry.duration ?? 0);
        const vidSeason = detectExplicitSeasonFromTitle(vidTitle);
        const mentionsSong = computeTitleRelevance(relevanceTarget, vidTitle, romajiAlias) > 0;
        if (
          !mentionsSong &&
          stage2ExpectedSeason > 0 &&
          vidSeason > 0 &&
          vidSeason !== stage2ExpectedSeason
        ) {
          continue;
        }
        if (!mentionsSong && (duration < 72 || duration > 118 || !matchesStage2Theme(vidTitle))) {
          continue;
        }

        const url = entry.webpage_url ?? `https://www.youtube.com/watch?v=${id}`;
        const thumbnail = `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;

        const { tier, isOfficial, score, isRelated } = scoreAnisongCandidate(
          mentionsSong ? relevanceTarget : stage2Anime,
          primaryArtist,
          vidTitle,
          channel,
          '',
          duration,
          [...contextTokens, stripDecorativeSymbols(stage2Anime).toLowerCase()],
          stage2ExpectedSeason,
          romajiAlias,
          tieUp.artistEn
        );
        if (!isRelated) continue;
        if (!mentionsSong && tier !== 'NCOP/NCED' && tier !== 'OP/ED') continue;
        acceptedIds.add(`yt:${id}`);
        candidates.push({
          id: `yt:${id}`,
          title: vidTitle,
          url,
          thumbnail,
          duration,
          channel,
          platform: 'youtube',
          tier,
          isOfficial,
          score: mentionsSong ? score + 40 : isOfficial ? score + 65 : score,
        });
      }

      for (const item of biliAnimeOp) {
        const bvid = item.bvid;
        if (!bvid || acceptedIds.has(`bili:${bvid}`)) continue;
        const vidTitle = decodeHtmlEntities((item.title ?? 'Untitled').replace(/<[^>]+>/g, ''));
        const channel = item.author ?? '';
        const tags = item.tag ?? '';
        if (isExcludedVideo(vidTitle, channel, tags, primaryArtist)) continue;
        const duration = parseBiliDuration(item.duration);
        const vidSeason = detectExplicitSeasonFromTitle(vidTitle);
        const mentionsSong = computeTitleRelevance(relevanceTarget, vidTitle, romajiAlias) > 0;
        if (
          !mentionsSong &&
          stage2ExpectedSeason > 0 &&
          vidSeason > 0 &&
          vidSeason !== stage2ExpectedSeason
        ) {
          continue;
        }
        if (!mentionsSong && (duration < 72 || duration > 118 || !matchesStage2Theme(vidTitle))) {
          continue;
        }

        const url = `https://www.bilibili.com/video/${bvid}`;
        const thumbnail = toCompactBiliThumb(item.pic ?? '');
        const { tier, isOfficial, score, isRelated } = scoreAnisongCandidate(
          mentionsSong ? relevanceTarget : stage2Anime,
          primaryArtist,
          vidTitle,
          channel,
          tags,
          duration,
          [...contextTokens, stripDecorativeSymbols(stage2Anime).toLowerCase()],
          stage2ExpectedSeason,
          romajiAlias,
          tieUp.artistEn
        );
        if (!isRelated) continue;
        if (!mentionsSong && tier !== 'NCOP/NCED' && tier !== 'OP/ED') continue;
        acceptedIds.add(`bili:${bvid}`);
        candidates.push({
          id: `bili:${bvid}`,
          title: vidTitle,
          url,
          thumbnail,
          duration,
          channel,
          platform: 'bilibili',
          tier,
          isOfficial,
          score: mentionsSong ? score + 40 : isOfficial ? score + 65 : score,
        });
      }
    }
  }

  // Stage 2B: Official Anime PV Visual Supplement
  // For VJing (especially when only 1-2 animated videos matched, or for insert/character songs),
  // fetch genuine official TV Anime PVs (PV第1弾 / PV第2弾 / 本PV) from official publisher channels
  // so VJs always have clean animated footage from the exact anime instead of static album art!
  const animatedVisualCount = candidates.filter(
    (c) =>
      c.score >= 0 &&
      (c.tier === 'NCOP/NCED' ||
        c.tier === 'LIVE' ||
        c.tier === 'PV' ||
        (c.tier === 'OP/ED' && (c.isOfficial || (c.duration >= 72 && c.duration <= 135))))
  ).length;

  const pvWorkTarget = resolvedWorkForStage2 || workPart;
  if (pvWorkTarget && animatedVisualCount < 4) {
    const ytPvQuery = `${pvWorkTarget} ${seasonTagJp} TVアニメ PV`.replace(/\s+/g, ' ').trim();
    const ytPvEntries = await runYtSearch(ytPvQuery, 8, cookieAuth);
    const NON_ANIME_PV_REGEX =
      /コミックス|コミック|漫画|マンガ|単行本|発売記念|小説|ラノベ|原作|blu-?ray|dvd|\bbd\b|グッズ|フィギュア|コラボ|カフェ|ゲーム|アプリ|パチンコ|スロット|番宣|web予告|次回予告|第\d+話|話予告|cm\d*秒|\d+秒|告知pv|ミニアルバム/i;
    const animeCompact = stripDecorativeSymbols(pvWorkTarget).replace(/\s+/g, '').toLowerCase();

    let addedPvs = 0;
    for (const entry of ytPvEntries) {
      if (addedPvs >= 3) break;
      const id = entry.id;
      if (!id || acceptedIds.has(`yt:${id}`)) continue;

      const vidTitle = decodeHtmlEntities(entry.title ?? 'Untitled');
      const channel = entry.channel ?? entry.uploader ?? '';
      const duration = Number(entry.duration ?? 0);
      if (duration < 40 || duration > 240) continue;
      if (/\s-\s*Topic$/i.test(channel.trim())) continue;
      if (isExcludedVideo(vidTitle, channel, '', primaryArtist)) continue;
      if (NON_ANIME_PV_REGEX.test(vidTitle)) continue;

      const isOfficialPub =
        !UNOFFICIAL_OR_FAKE_REGEX.test(`${vidTitle} ${channel}`) &&
        OFFICIAL_CHANNEL_REGEX.test(channel);
      if (!isOfficialPub) continue;

      const titleCompact = stripDecorativeSymbols(vidTitle).replace(/\s+/g, '').toLowerCase();
      if (animeCompact.length >= 2 && !titleCompact.includes(animeCompact)) continue;
      if (!/\bpv\b|ティザー|トレーラー|trailer|プロモーション/i.test(vidTitle)) continue;

      const vidSeason = detectExplicitSeasonFromTitle(vidTitle);
      if (
        tieUp.expectedSeason > 0 &&
        vidSeason > 0 &&
        vidSeason !== tieUp.expectedSeason
      ) {
        continue;
      }

      acceptedIds.add(`yt:${id}`);
      candidates.push({
        id: `yt:${id}`,
        title: vidTitle,
        url: entry.webpage_url ?? `https://www.youtube.com/watch?v=${id}`,
        thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
        duration,
        channel,
        platform: 'youtube',
        tier: 'PV',
        isOfficial: true,
        score: 380 - addedPvs * 8,
      });
      addedPvs++;
    }
  }

  // Drop completely unrelated videos (negative score = neither song title nor anime/artist matched)
  let validCandidates = candidates.filter((c) => c.score >= 0);
  if (fullQuery) {
    // Apply before per-platform truncation so TV edits cannot fill all slots.
    for (const c of validCandidates) c.score += fullLengthBonus(relevanceTarget, songSeconds, c);
  }

  // Only if ZERO real videos were found anywhere, fall back to at most 1 Topic track
  if (validCandidates.length === 0 && topicFallbacks.length > 0) {
    topicFallbacks.sort((a, b) => b.score - a.score);
    validCandidates = [topicFallbacks[0]];
  }

  // Enforce diversity so one fan subber uploading 6 character-special editions ("霞特别版/雫特别版/歩夢特别版/嵐珠特别版")
  // can NEVER crowd out the original full-cast version or other channels!
  const songAsksSpecial = /特别版|特別版|solo\s*ver|ソロ|ver\.?/i.test(relevanceTarget);
  const isSpecialVariantTitle = (t: string) =>
    !songAsksSpecial &&
    /(?:特别版|特別版|キャラ\s*ver\.?|ソロ\s*ver\.?|\bsolo\s*ver\.?|[\u3040-\u30ff\u4e00-\u9fff]{1,6}\s*(?:特别版|特別版|ver\.?))/i.test(
      t.normalize('NFKC')
    );

  const pickDiverse = (
    pool: AnisongVideoCandidate[],
    limit: number,
    existing: AnisongVideoCandidate[] = []
  ): AnisongVideoCandidate[] => {
    const picked: AnisongVideoCandidate[] = [];
    const seenIds = new Set(existing.map((c) => c.id));
    const channelCounts = new Map<string, number>();
    let specialCount = 0;
    for (const c of existing) {
      const chKey = stripDecorativeSymbols(c.channel).toLowerCase() || c.id;
      channelCounts.set(chKey, (channelCounts.get(chKey) ?? 0) + 1);
      if (isSpecialVariantTitle(c.title)) specialCount++;
    }
    const deferred: AnisongVideoCandidate[] = [];

    for (const c of pool) {
      if (picked.length >= limit) break;
      if (seenIds.has(c.id)) continue;
      const chKey = stripDecorativeSymbols(c.channel).toLowerCase() || c.id;
      const maxPerCh = c.isOfficial ? 3 : 2;
      const curChCount = channelCounts.get(chKey) ?? 0;
      const isSpec = isSpecialVariantTitle(c.title);

      if (curChCount >= maxPerCh || (isSpec && specialCount >= 1)) {
        deferred.push(c);
        continue;
      }
      seenIds.add(c.id);
      channelCounts.set(chKey, curChCount + 1);
      if (isSpec) specialCount++;
      picked.push(c);
    }

    // Only backfill from deferred if we didn't even get 3 diverse videos on this platform
    if (picked.length < Math.min(limit, 3)) {
      for (const c of deferred) {
        if (picked.length >= Math.min(limit, 3)) break;
        if (seenIds.has(c.id)) continue;
        seenIds.add(c.id);
        picked.push(c);
      }
    }
    return picked;
  };

  // Balanced 5 YouTube + 5 Bilibili quota, then final ranking strictly by content score (platform-agnostic)
  const ytRanked = validCandidates
    .filter((c) => c.platform === 'youtube')
    .sort((a, b) => b.score - a.score);
  let biliRanked = validCandidates
    .filter((c) => c.platform === 'bilibili')
    .sort((a, b) => b.score - a.score);

  // Fast (~150ms parallel) Bilibili liveness check on top candidates:
  // Bilibili search index often caches deleted / geo-blocked BV videos (`code: -404 / -403 / 62002`).
  // Filtering dead BVs upfront prevents users from clicking broken "deleted or geo-restricted" links!
  if (biliRanked.length > 0) {
    const biliCookie = await getBilibiliCookieHeader(cookieAuth);
    const toVerify = biliRanked.slice(0, 8);
    const deadIds = new Set<string>();
    await Promise.all(
      toVerify.map(async (cand) => {
        const bvid = cand.id.replace(/^bili:/, '');
        if (!/^BV[0-9A-Za-z]+$/.test(bvid)) return;
        try {
          const info = await httpsGetJson<{ code?: number }>(
            `https://api.bilibili.com/x/web-interface/view?bvid=${bvid}`,
            1800,
            {
              'User-Agent': DEFAULT_UA,
              Referer: 'https://www.bilibili.com/',
              Cookie: biliCookie,
            }
          );
          if (
            info &&
            typeof info.code === 'number' &&
            (info.code === -404 || info.code === -403 || info.code === 62002 || info.code === 62004)
          ) {
            deadIds.add(cand.id);
          }
        } catch {
          // Ignore transient network errors so valid videos are never falsely dropped
        }
      })
    );
    if (deadIds.size > 0) {
      biliRanked = biliRanked.filter((c) => !deadIds.has(c.id));
    }
  }

  const ytPicked = pickDiverse(ytRanked, 5);
  const biliPicked = pickDiverse(biliRanked, 5, ytPicked);
  const selected: AnisongVideoCandidate[] = [...ytPicked, ...biliPicked];

  // For 2.5D franchises (Love Live / BanG Dream / Uma Musume / iM@S / etc.), guarantee up to 3 real
  // Live concert cuts are present in the final 10 recommendations if any were found!
  if (is25DFranchise) {
    const pickedIds = new Set(selected.map((c) => c.id));
    const currentLiveCount = selected.filter((c) => c.tier === 'LIVE').length;
    if (currentLiveCount < 3) {
      const extraLives = validCandidates
        .filter((c) => c.tier === 'LIVE' && !pickedIds.has(c.id))
        .sort((a, b) => b.score - a.score)
        .slice(0, 3 - currentLiveCount);
      for (const liveCand of extraLives) {
        if (selected.length < 10) {
          selected.push(liveCand);
          pickedIds.add(liveCand.id);
        } else {
          // Replace the lowest-scoring non-LIVE, non-NCOP candidate
          let replaceIdx = -1;
          let minScore = Infinity;
          for (let i = 0; i < selected.length; i++) {
            const cur = selected[i];
            if (cur.tier !== 'LIVE' && cur.tier !== 'NCOP/NCED' && cur.score < minScore) {
              minScore = cur.score;
              replaceIdx = i;
            }
          }
          if (replaceIdx >= 0) {
            pickedIds.delete(selected[replaceIdx].id);
            selected[replaceIdx] = liveCand;
            pickedIds.add(liveCand.id);
          }
        }
      }
    }
  }

  // If one platform has fewer than 5 results, backfill remaining slots up to 10 from the other platform (preserving diversity cap)
  if (selected.length < 10) {
    const remainingPool = [...ytRanked, ...biliRanked].sort((a, b) => b.score - a.score);
    const extra = pickDiverse(remainingPool, 10 - selected.length, selected);
    selected.push(...extra);
  }

  selected.sort((a, b) => b.score - a.score);
  return selected.slice(0, 10);
}
