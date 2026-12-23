# Tab Audio Router

Tab Audio Router is a Chrome Manifest V3 extension that captures the current tab's audio and replays it through the Web Audio API so each captured tab can have its own volume, stereo pan, limiter, and output device setting.

## Supported Environment

- Google Chrome 116 or later
- Windows 11 is the primary target
- Manifest V3
- No npm install or build step is required

## Install

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select this repository directory.

## Usage

1. Open a tab that is playing audio.
2. Open the extension popup.
3. Click **Enable audio processing**.
4. Choose **Output**. If needed, click **Add / Select audio device**. After using the permission page, return to the original tab and reopen the popup.
5. Set **Volume** (0–600%), then **Pan** and **Limiter**. Turn down system volume before boosting. The limiter can reduce clipping but cannot guarantee safe listening levels.
6. Click **Stop processing** to return the tab to normal Chrome playback.

Multiple tabs can be processed at the same time. Each tab has an independent in-session audio session.

## Permissions

- `activeTab`: allows targeting the invoked tab and reading its title and URL scheme.
- `tabCapture`: captures audio from the selected tab after the user clicks the enable button.
- `offscreen`: creates an offscreen document where Web Audio can run outside the Manifest V3 service worker.
- `storage`: keeps per-tab settings, processing intent and detected devices in session memory. On upgrade, removes old disk-backed preferences.

The extension does not request host permissions such as `<all_urls>` and does not send user data anywhere.

## Output Device Permission

Chrome may require the user to explicitly approve non-default audio output devices. The popup uses `navigator.mediaDevices.selectAudioOutput()` when available. If that API is unavailable, the **Add / Select audio device** button opens `device-permission.html` in a normal extension tab. Only after you click **Allow microphone for device detection**, that page requests temporary microphone access with `navigator.mediaDevices.getUserMedia({ audio: true })`, lists outputs, stops all tracks even on enumeration failure, stores output IDs and names for this browser session, and lets the popup use them after it is reopened. The offscreen audio session applies the selected device with `AudioContext.setSinkId()`.

If `AudioContext.setSinkId()` or audio output selection is unavailable in the current Chrome build, the extension keeps volume and pan processing enabled and disables only output device routing.

## Architecture

- `service-worker.js`: handles popup requests, creates the offscreen document, obtains `chrome.tabCapture.getMediaStreamId()` IDs, stores tab settings, and cleans up closed tabs.
- `offscreen.html` / `offscreen.js`: turns tab stream IDs into `MediaStream` objects, owns per-tab `AudioSession` objects, and connects `MediaStreamAudioSourceNode -> GainNode -> StereoPannerNode -> optional DynamicsCompressorNode limiter -> AudioContext.destination`.
- `popup.html` / `popup.css` / `popup.js`: displays the current tab controls, lists output devices when possible, and reports user-facing errors.

## Interruptions and troubleshooting

- Internal pages such as chrome:// cannot be captured. Start from a regular tab via the toolbar. The extension never reloads a page or starts paused media.
- The offscreen document uses USER_MEDIA for the tab stream. AUDIO_PLAYBACK has a documented 30-second silence limit. The worker can sleep and queries the document on demand. After the last session the worker checks for idle and closes the document.
- Context, track, capture and device events trigger checks even with the popup closed. A suspended context can resume. A failed or closed graph can be rebuilt using the same live stream. A muted track is reported, not treated as an ended capture. Silence alone triggers nothing.
- **Check your default speakers first.** If a selected device disappears, the extension retries with delays of 0.4, 1.2 and 2.4 seconds before the final attempt on System Default. Native calls can add delay. The dropdown retains your preference while the warning identifies fallback. A device change can restore the same ID. Select again if IDs or permissions change. Refusing microphone access still allows default playback.
- When capture ends, the offscreen document disappears or recovery fails, reopen the popup and click **Reconnect audio** for a fresh stream with your tab settings. Stop retains settings but clears reconnection intent. Closing the tab clears its settings. Browser restart or extension reload clears session data.
- If the video clock stops, check the player first. If it advances silently, check mute, gain, Windows mixer and actual output. A running audio clock cannot guarantee audible hardware output. Try Stop and Enable again. Stopping capture can restore normal Chrome volume and output immediately.

## Development and release

From the repository root, run `node --test` with recent Node.js (tested on 24) and Python 3 available as `python`. Tests simulate browser APIs. Run `python scripts/package.py` in PowerShell or Linux to build and verify `dist/tab-audio-router-1.0.0.zip`. Extract it and load that directory as unpacked for release testing.

[Privacy / プライバシー](PRIVACY.md) · [Windows tests and local logs](docs/manual-test.md) · [Store listing](docs/chrome-web-store.md) · [Release checklist](docs/release-checklist.md)

### API references

[Tab capture and Chrome 116 stream IDs](https://developer.chrome.com/docs/extensions/reference/api/tabCapture) · [Offscreen lifetime](https://developer.chrome.com/docs/extensions/reference/api/offscreen) · [Session storage](https://developer.chrome.com/docs/extensions/reference/api/storage) · [Web Audio output and microphone permission](https://developer.chrome.com/blog/audiocontext-setsinkid) · [Output picker and transient activation](https://www.w3.org/TR/audio-output/)

### GitHub Actions

[Test and package](https://github.com/dj-kata/chrome-tab-audio-manager/actions/workflows/package.yml) runs on pull requests, pushes to main, manual runs and v-prefixed tag pushes. Open a successful run and download `tab-audio-router-<version>.zip` from **Artifacts**. This is the extension ZIP itself. Extract it for Load unpacked or upload it directly to the Chrome Web Store.

Only pushing a new tag matching the manifest version (for example `v1.0.0`) publishes a GitHub Release with the tested ZIP. Manual runs never publish. Chrome Web Store submission remains manual.
