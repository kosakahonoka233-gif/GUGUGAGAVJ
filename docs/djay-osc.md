# Automatic VJ with djay Pro

This fork adds a **djay** button to [GUGUGAGAVJ](https://github.com/kosakahonoka233-gif/GUGUGAGAVJ). It uses the [OSC messages from djay Pro](https://help.algoriddim.com/user-manual/djay-pro-mac/settings/osc) on the same computer. Music stays in djay. No microphone, audio driver or MIDI mapping is needed.

## Connect

1. Launch **GUGUGAGAVJ-djay** and click **djay → Start Auto VJ**. The listener is off at launch. It binds only to `127.0.0.1` over UDP. Port `10000` is the default.
2. In **djay Pro → Settings → Advanced**, turn on **Enable OSC** with the same address and port. If tracks are already loaded and the panel shows timing but no titles, click **Stop** and then **Start** in djay’s **OSC** settings. This resends metadata without restarting playback.
3. Load a song. Each row shows the track, transport, channel level and match status. Give online searches time to finish before fading in the deck. The program monitor follows djay when you press Play.
4. Close the panel to keep automation running. Select **PGM** for the main picture and **Output** for a projector. Keep Pro DJ Link auto-crossfade off when using OSC.
5. **Stop Auto VJ** releases the local port and stops automatic changes. Current videos remain available for manual mixing. Turning off OSC in djay also stops transmission. After three seconds of silence Auto VJ reports a lost connection and leaves current visuals alone.

## Prepare a set

- **Saved tracks** lets you enter title and artist exactly as they appear in djay and assign a local video before the set. Matching ignores capitalization, width differences and repeated whitespace. To avoid typing, click the folder icon on a live deck. Files stay in place. Reassign them if moved.
- **Offset** is expressed in seconds. Set `+8` to start eight seconds into a video, or `-4` to hold the first frame for four seconds. Press Enter or click outside the field to save. Short videos loop. Cuts, remixes and TV edits may need a separately edited clip for precise sync.
- A local assignment takes priority. With online search enabled, Auto VJ next tries a pinned link and then up to three ranked candidates from the existing anisong search. For songs of at least 2:30, it prefers videos matching the title and within 12% of the song duration reported by djay. It keeps an alternative provider in the shortlist when available. A matching duration can still mean a different performance, an intro or static artwork. Use the bookmark icon to pin a working result. The circular arrow retries a lookup. Manual video replacement suspends automation on that deck until retry or a song change.
- Choose a **Fallback loop** to cover missing or unplayable matches. In online mode an unsuccessful lookup retries once after eight seconds. Network delays and unrelated search results are possible. For a rehearsed set, verify local clips ahead of time and uncheck online search. Local library entries and offsets are saved in this app's local profile.
- Online mode can send track metadata to Wikipedia, YouTube and Bilibili via the existing search worker. It uses the fork's own stream authentication settings. Disabling search stops new online lookups. Already playing streams still require a connection.
- Automatic videos start muted with headphone cue off. Auto VJ prefers seekable 720p H.264 video-only streams to reduce buffering. Load a link manually if you also need its audio. Video rate follows the current/base BPM ratio within 0.5×–2×, with temporary corrections of up to 10% for drift. Beat events drive the existing optional beat effects.
- The mixer uses decks 1–4 as A–D, assumes A/C on the left and B/D on the right, and blends the two strongest playing, ready decks using crossfader position and channel levels. Other hardware assignments can differ. During a short buffering gap it keeps the last frame of the same clip in the fade. A decoder error or a five-second stall removes the clip from the mix and allows one recovery attempt with a different source. If no deck has a picture the output holds its last image.

## Build and test

Use Node 22.18+ and a current npm. The [upstream macOS workflow](../.github/workflows/build-macos.yml) describes the runtime packaging inputs. Use the fork's packaging command below for its distinct app name and ID.

```sh
npm ci --ignore-scripts
node node_modules/electron/install.js
node node_modules/ffmpeg-static/install.js
npm run build
npm test
npm run test:djay
```

The Electron smoke test requires an interactive desktop and `ffmpeg` on PATH (or set `FFMPEG`). It uses a temporary app profile, generated silent WebM video and real OSC packets on a temporary port. The standard test simulates only the online services. Set `DJAY_TEST_ONLINE=1` for a live lookup and playback test with a public example song. This test depends on network and regional availability.

For a local Apple Silicon build with a matching upstream 1.2.0 app already installed, the following copies the icon and optional media helpers into ignored build directories. It does not change the upstream app.

```sh
src=/Applications/GUGUGAGAVJ.app/Contents
mkdir -p build/ffmpeg-mac-arm64
cp "$src/Resources/icon.icns" build/
cp "$src/Resources/bin/yt-dlp" "$src/Resources/bin/shazam_recognize" bin/
cp "$src/Frameworks/Electron Framework.framework/Versions/A/Libraries/libffmpeg.dylib" build/ffmpeg-mac-arm64/
npm run pack:djay
codesign --verify --deep --strict release/mac-arm64/GUGUGAGAVJ-djay.app
```

The resulting app is locally ad-hoc signed. The original [license](../LICENSE) and [third-party notices](../THIRD_PARTY_NOTICES.md) are included. No binaries or personal mappings are committed.
