import asyncio
import io
import json
import sys
import wave
from shazamio import Shazam


def slice_wav_window(audio_path: str, start_sec: float, duration_sec: float) -> bytes | None:
    """Return a [start_sec, start_sec + duration_sec] slice of a WAV file as in-memory WAV bytes."""
    try:
        with wave.open(audio_path, "rb") as wf:
            n_channels = wf.getnchannels()
            sampwidth = wf.getsampwidth()
            framerate = wf.getframerate()
            n_frames = wf.getnframes()
            total_sec = n_frames / float(framerate or 1)
            if total_sec < duration_sec + 0.5:
                return None
            clamped_start = min(max(0.0, start_sec), max(0.0, total_sec - duration_sec))
            start_frame = int(clamped_start * framerate)
            keep_frames = min(n_frames - start_frame, int(duration_sec * framerate))
            if keep_frames <= 0:
                return None
            wf.setpos(start_frame)
            raw = wf.readframes(keep_frames)

        buf = io.BytesIO()
        with wave.open(buf, "wb") as out_wf:
            out_wf.setnchannels(n_channels)
            out_wf.setsampwidth(sampwidth)
            out_wf.setframerate(framerate)
            out_wf.writeframes(raw)
        return buf.getvalue()
    except Exception:
        return None


def parse_track(out: dict) -> dict | None:
    track = out.get("track") if isinstance(out, dict) else None
    if not track:
        return None

    title = track.get("title") or ""
    artist = track.get("subtitle") or ""
    images = track.get("images") or {}
    cover_art = images.get("coverarthq") or images.get("coverart") or ""
    genres = []
    if isinstance(track.get("genres"), dict):
        primary = track["genres"].get("primary")
        if primary:
            genres.append(primary)

    album = ""
    for sec in track.get("sections") or []:
        if sec.get("type") == "SONG":
            for meta in sec.get("metadata") or []:
                if meta.get("title") in ("Album", "アルバム", "专辑") and meta.get("text"):
                    album = meta["text"]
                    break

    return {
        "found": True,
        "title": title,
        "artist": artist,
        "album": album,
        "coverArt": cover_art,
        "genres": genres,
    }


async def recognize_bytes_safe(shazam: Shazam, wav_bytes: bytes) -> dict | None:
    try:
        out = await asyncio.wait_for(shazam.recognize(wav_bytes), timeout=10.0)
        return parse_track(out)
    except Exception:
        return None


async def recognize_file(audio_path: str) -> dict:
    # Use ja-JP / JP endpoint so Japanese / Anisong titles & artists return in their native
    # original language instead of Romanized English, while English/Chinese tracks stay native.
    # Keep to ONE clean request per invocation to avoid triggering Shazam HTTP 429 rate limits.
    shazam = Shazam(language="ja-JP", endpoint_country="JP")
    out = await asyncio.wait_for(shazam.recognize(audio_path), timeout=15.0)
    parsed = parse_track(out)
    if parsed:
        return parsed
    return {"found": False}


def main() -> None:
    if len(sys.argv) < 2:
        print(json.dumps({"found": False, "error": "Missing audio file path"}))
        sys.exit(1)

    audio_path = sys.argv[1]
    try:
        result = asyncio.run(recognize_file(audio_path))
        # ensure_ascii=True guarantees 100% codepage-independent UTF-8 JSON across all Windows locales
        print(json.dumps(result, ensure_ascii=True))
    except asyncio.TimeoutError:
        print(
            json.dumps(
                {
                    "found": False,
                    "error": "Shazam API timed out (network slow or rate-limited). Please wait 3s and retry.",
                },
                ensure_ascii=True,
            )
        )
        sys.exit(1)
    except Exception as exc:
        print(
            json.dumps(
                {"found": False, "error": str(exc) or repr(exc)},
                ensure_ascii=True,
            )
        )
        sys.exit(1)


if __name__ == "__main__":
    main()
