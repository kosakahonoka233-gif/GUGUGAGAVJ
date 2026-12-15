import Fuse from 'fuse.js';

export interface SanitizedTrackQuery {
  titleCore: string;
  artistCore: string;
  primaryQuery: string;
  fallbackQuery: string;
}

export interface LocalVideoMatchItem {
  filePath: string;
  fileName: string;
  folderPath: string;
  shortFolder: string;
  extension: string;
  sizeBytes: number;
  score?: number;
}

// Bracketed metadata noise commonly appended to Shazam / Pro DJ Link / streaming track titles
const BRACKET_NOISE_RE =
  /[\(\[（【《「『](?:[^)\]）】》」』]*(?:tv\s*size|full\s*(?:ver|version)?|short\s*(?:ver|version)?|game\s*size|anime\s*(?:ver|edit|size)|official\s*(?:music\s*)?video|music\s*video|lyric\s*video|mv|pv|ncop|nced|op|ed|ver\.?|version|edit|mix|remix|instrumental|inst\.?|off\s*vocal|karaoke|live|acoustic|remaster(?:ed)?|feat\.?|ft\.?|cv[:.\s]|テーマ|サイズ|フル|インスト|オフボーカル|公式|アニメ)[^)\]）】》」』]*)[\)\]）】》」』]/gi;

const TRAILING_NOISE_RE =
  /(?:\s*[-–—~～/｜|]\s*(?:tv\s*size|full\s*ver\.?|short\s*ver\.?|instrumental|off\s*vocal|karaoke|official\s*(?:music\s*)?video|music\s*video|lyric\s*video|remaster(?:ed)?|live|remix|ver\.?\s*[\w.]+|tvサイズ|インスト).*$)/gi;

const FEAT_TAIL_RE = /\s+(?:feat\.?|ft\.?|featuring|with)\s+.+$/i;

// Strip decorative symbols that frequently prevent exact filename matches
const NOISE_SYMBOLS_RE = /[☆★♪♫♬♡♥♦♣♠※†‡•・\/\\:*?"<>|[\](){}（）【】「」『』《》~～!！?？,，。．]+/g;

export function cleanKeywordText(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';
  let text = raw.normalize('NFKC').trim();
  // Iteratively strip noisy parenthetical/bracketed tags
  let prev = '';
  for (let i = 0; i < 3 && text !== prev; i++) {
    prev = text;
    text = text.replace(BRACKET_NOISE_RE, ' ');
  }
  text = text
    .replace(TRAILING_NOISE_RE, ' ')
    .replace(FEAT_TAIL_RE, ' ')
    .replace(/\b(?:ver|version)\.?\s*\d*(?:\.\d+)*\b/gi, ' ')
    .replace(/\b(?:cv)[:.\s]*[^\s,、/]+/gi, ' ')
    .replace(NOISE_SYMBOLS_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Safety fallback: if aggressive cleaning emptied the string, keep symbol-stripped raw text
  if (!text) {
    text = raw
      .normalize('NFKC')
      .replace(NOISE_SYMBOLS_RE, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  return text.slice(0, 120);
}

/**
 * Clean raw Shazam / Pro DJ Link Track Title & Artist into primary & fallback search terms.
 */
export function sanitizeTrackQuery(
  rawTitle: string,
  rawArtist = ''
): SanitizedTrackQuery {
  const titleCore = cleanKeywordText(rawTitle);
  // Take primary artist if multiple artists are joined by " / ", ", ", "、", "&"
  const firstArtist = rawArtist
    ? rawArtist.split(/\s*(?:\/|&|、|,|feat\.?|ft\.?)\s*/i)[0] ?? rawArtist
    : '';
  const artistCore = cleanKeywordText(firstArtist);

  const primaryQuery = titleCore || artistCore;
  const fallbackQuery =
    artistCore && artistCore.toLowerCase() !== primaryQuery.toLowerCase()
      ? artistCore
      : '';

  return {
    titleCore,
    artistCore,
    primaryQuery,
    fallbackQuery,
  };
}

/**
 * Deduplicate and rank local video candidates by relevance using Fuse.js.
 */
export function rankLocalVideoResults(
  items: LocalVideoMatchItem[],
  primaryQuery: string,
  fallbackQuery = '',
  maxResults = 15
): LocalVideoMatchItem[] {
  // 1. Deduplicate by case-insensitive normalized path
  const dedup = new Map<string, LocalVideoMatchItem>();
  for (const item of items) {
    if (!item.filePath) continue;
    const key = item.filePath.replace(/\\/g, '/').toLowerCase();
    if (!dedup.has(key)) {
      dedup.set(key, item);
    }
  }
  const unique = Array.from(dedup.values());
  if (unique.length <= 1) return unique.slice(0, maxResults);

  const qPrimary = cleanKeywordText(primaryQuery).toLowerCase();
  const qFallback = cleanKeywordText(fallbackQuery).toLowerCase();
  const effectiveQuery = qPrimary || qFallback;
  if (!effectiveQuery) return unique.slice(0, maxResults);

  const searchable = unique.map((item) => ({
    item,
    baseName: item.fileName.replace(/\.[^.]+$/, ''),
    cleanBase: cleanKeywordText(item.fileName.replace(/\.[^.]+$/, '')).toLowerCase(),
    folderName: item.shortFolder.toLowerCase(),
  }));

  const fuse = new Fuse(searchable, {
    keys: [
      { name: 'baseName', weight: 0.55 },
      { name: 'cleanBase', weight: 0.35 },
      { name: 'folderName', weight: 0.1 },
    ],
    includeScore: true,
    ignoreLocation: true,
    threshold: 0.72,
    minMatchCharLength: 1,
  });

  const fuseScoreMap = new Map<string, number>();
  for (const res of fuse.search(effectiveQuery)) {
    const k = res.item.item.filePath.replace(/\\/g, '/').toLowerCase();
    fuseScoreMap.set(k, res.score ?? 0.5);
  }
  if (qFallback && qFallback !== effectiveQuery) {
    for (const res of fuse.search(qFallback)) {
      const k = res.item.item.filePath.replace(/\\/g, '/').toLowerCase();
      const s = (res.score ?? 0.5) + 0.18; // Slightly prefer direct title match over artist-only match
      const prev = fuseScoreMap.get(k);
      if (prev === undefined || s < prev) {
        fuseScoreMap.set(k, s);
      }
    }
  }

  const scored = searchable.map((entry) => {
    const k = entry.item.filePath.replace(/\\/g, '/').toLowerCase();
    let rankScore = fuseScoreMap.get(k) ?? 0.85;
    // Boost direct substring matches on the cleaned filename
    if (qPrimary && entry.cleanBase.includes(qPrimary)) {
      rankScore = Math.min(rankScore, 0.05);
    } else if (qFallback && entry.cleanBase.includes(qFallback)) {
      rankScore = Math.min(rankScore, 0.25);
    }
    return {
      ...entry.item,
      score: Number((1 - Math.min(1, rankScore)).toFixed(3)),
      _rank: rankScore,
    };
  });

  scored.sort((a, b) => {
    if (Math.abs(a._rank - b._rank) > 0.005) return a._rank - b._rank;
    return a.fileName.localeCompare(b.fileName);
  });

  return scored.slice(0, maxResults).map(({ _rank: _unused, ...rest }) => rest);
}
