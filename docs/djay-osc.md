# djay Pro OSC Video Sync

OSC sync uses the [OSC messages from djay Pro](https://help.algoriddim.com/user-manual/djay-pro-mac/settings/osc) on the same computer. Music stays in djay. No microphone, audio driver or MIDI mapping is needed.

## Connect

1. Launch **GUGUGAGAVJ**, open the **`LINK: OFF ⌄`** dropdown, select **djay Pro (OSC)**, and click **Start**. The listener is off at launch. It binds only to `127.0.0.1` over UDP. Port `10000` is the default.
2. In **djay Pro → Settings → Advanced**, turn on **Enable OSC** with the same address and port. If tracks are already loaded and the panel shows timing but no titles, click **Stop** and then **Start** in djay’s **OSC** settings. This resends metadata without restarting playback.
3. Load a song. Each row shows the track, transport, channel level and match status. Give online searches time to finish before fading in the deck. The program monitor follows djay when you press Play.
4. Close the panel to keep OSC sync running. Select **PGM** for the main picture and **Output** for a projector. Keep Pro DJ Link auto-crossfade off when using OSC.
5. **Stop** releases the local port and stops OSC sync. Current videos remain available for manual mixing. Turning off OSC in djay also stops transmission. After three seconds of silence the receiver reports a lost connection and leaves current visuals alone.

## Prepare a set

Use **Saved tracks** for automatic playback. The separate **Local Clip Matcher** window also lets you send a clip to a deck manually. That deck stays under manual control until you click **Retry** or load a different track in djay.

- **Saved tracks** lets you enter title and artist exactly as they appear in djay and assign a local video before the set. Matching ignores capitalization, width differences and repeated whitespace. To avoid typing, click the folder icon on a live deck. Files stay in place. Reassign them if moved.
- **Offset** is expressed in seconds. Set `+8` to start eight seconds into a video, or `-4` to hold the first frame for four seconds. Press Enter or click outside the field to save. Short videos loop. Cuts, remixes and TV edits may need a separately edited clip for precise sync.
- A local assignment takes priority. With online search enabled, OSC sync next tries a pinned link and then up to three ranked candidates from the existing anisong search. For songs of at least 2:30, it prefers videos matching the title and within 12% of the song duration reported by djay. It keeps an alternative provider in the shortlist when available. A matching duration can still mean a different performance, an intro or static artwork. Use the bookmark icon to pin a working result. The circular arrow retries a lookup. Manual video replacement suspends OSC sync on that deck until retry or a song change.
- Choose a **Fallback loop** to cover missing or unplayable matches. Online search is **off by default** so local-only sets never send external requests unintentionally; check the online search box if you want automatic online fallback. In online mode an unsuccessful lookup retries once after eight seconds. Network delays and unrelated search results are possible. For a rehearsed set, verify local clips ahead of time and keep online search unchecked. Local library entries and offsets are saved in this app's local profile.
- Online mode can send track metadata to Wikipedia, YouTube and Bilibili via the existing search worker. It uses the app’s stream authentication settings. Disabling search stops new online lookups. Already playing streams still require a connection.
- Synced videos start muted with headphone cue off. OSC sync prefers seekable 720p H.264 video-only streams to reduce buffering. Load a link manually if you also need its audio. Video rate follows the current/base BPM ratio within 0.5×–2×, with temporary corrections of up to 10% for drift. Beat events drive the existing optional beat effects.
- The mixer uses decks 1–4 as A–D, assumes A/C on the left and B/D on the right, and blends the two strongest playing, ready decks using crossfader position and channel levels. Other hardware assignments can differ. During a short buffering gap it keeps the last frame of the same clip in the fade. A decoder error or a five-second stall removes the clip from the mix and allows one recovery attempt with a different source. If no deck has a picture the output holds its last image.

## Build and test

Use Node 22.18+ and a current npm. See the [macOS workflow](../.github/workflows/build-macos.yml) for packaging instructions.

```sh
npm ci --ignore-scripts
node node_modules/electron/install.js
node node_modules/ffmpeg-static/install.js
npm run build
npm test
npm run test:djay
```

The Electron smoke test requires an interactive desktop and `ffmpeg` on PATH (or set `FFMPEG`). It uses a temporary app profile, generated silent WebM video and real OSC packets on a temporary port. The standard test simulates only the online services. Set `DJAY_TEST_ONLINE=1` for a live lookup and playback test with a public example song. This test depends on network and regional availability.
