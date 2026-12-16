interface Candidate {
  title: string;
  duration: number;
  channel: string;
  tier: string;
  isOfficial: boolean;
}

// Disambiguate edits of the same song. Do not promote a different song,
// a trailer for the same show, or an audio-only upload on length alone.
const compact = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

export function fullLengthBonus(title: string, seconds: number, candidate: Candidate, artist = ''): number {
  if (!Number.isFinite(seconds) || seconds < 150 ||
      !Number.isFinite(candidate.duration) || candidate.duration <= 0 ||
      / - Topic$/i.test(candidate.channel) ||
      /\b(?:audio|lyrics?|karaoke|trailer|teaser|cover|hi-res|flac|ost)\b|歌ってみた|試聴|カラオケ|歌詞付き/i.test(candidate.title)) return 0;
  const delta = Math.abs(candidate.duration - seconds);
  if (delta > Math.max(18, seconds * 0.12)) return 0;
  // Concert uploads often omit a recording's year tag. Only allow that for
  // footage naming the artist, and never override a different explicit edition.
  const video = compact(candidate.title);
  const namedArtist = compact(artist);
  if ((candidate.tier === 'LIVE' || candidate.tier === 'PV') &&
      namedArtist.length >= 3 && video.includes(namedArtist) &&
      !/\d{4}ver(?:sion)?/.test(video)) {
    title = title.normalize('NFKC').replace(/\s*(?:[-–—]|\()\s*\d{4}\s*ver(?:sion)?\.?\s*\)?\s*$/i, '').trim();
  }
  const song = compact(title);
  if (!song || !video.includes(song)) return 0;
  // A shared artist and a similar duration do not make Heroine a match for Hero.
  if (song.length <= 4 || /^[a-z0-9]+$/i.test(title.trim())) {
    const words = candidate.title.normalize('NFKC').toLowerCase().split(/[^\p{L}\p{N}]+/u);
    if (!words.includes(song)) return 0;
  }
  // Offset the recognition worker's preference for 90-second creditless
  // openings. Preserve its artist, relevance and official-channel scores.
  const performance = candidate.isOfficial || candidate.tier === 'LIVE';
  return (performance ? 350 : 260) - Math.round(delta);
}
