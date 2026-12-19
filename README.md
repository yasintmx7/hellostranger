# Hello Stranger

A small anonymous chat app for **voice messages only**. Two adults are randomly paired; each can record, send, and play short voice notes. There is no text-message input, live calling, video, account, or database.

The frontend is React + Vite + Tailwind CSS. The separate `server/` app uses Node.js, Express, and Socket.IO. Everything needed for local development and separate Vercel / Render deployments is included.

## Quick start

Install **Node.js 24 LTS** and npm. Get the code first:

```sh
git clone https://github.com/yasintmx7/hellostranger.git
cd hellostranger
```

Then install both services and start them together:

```sh
npm install
npm --prefix server install
npm run dev
```

Open **http://localhost:5173**. The realtime server runs at **http://localhost:3001**; its health endpoint is `/health`.

The default local settings work without `.env` files. For explicit configuration, copy `.env.example` to `.env` and `server/.env.example` to `server/.env`, then restart the processes. In PowerShell:

```powershell
Copy-Item .env.example .env
Copy-Item server/.env.example server/.env
```

To run each part in a separate terminal:

```sh
# Terminal 1, from this folder
npm run dev:web

# Terminal 2, from this folder
npm --prefix server run dev
```

For a real conversation, open two tabs (or use two devices over HTTPS), confirm 18+, and press **Start** in each. One person alone will remain in the queue. The online count includes everyone connected, including visitors on the landing page; it is not a count of available matches.

## Environment variables

| Variable           | Where                               | Default / example                                                                                     |
| ------------------ | ----------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `VITE_SERVER_URL`  | Frontend `.env.production` / Vercel | Empty locally (same-origin Vite proxy); production: `https://hellostranger-voice-server.onrender.com` |
| `DEV_SERVER_URL`   | Vite development process            | Optional proxy target override; defaults to `http://127.0.0.1:3001`                                   |
| `PORT`             | `server/.env` / hosting platform    | `3001`; Render supplies it automatically                                                              |
| `CLIENT_ORIGINS`   | Server                              | Comma-separated exact origins. Locally: `http://localhost:5173,http://127.0.0.1:5173`                 |
| `TRUST_PROXY_HOPS` | Server                              | `0` for direct/local access; `1` for one trusted proxy, such as a standard Render deployment          |
| `NODE_ENV`         | Server                              | Set to `production` on the host                                                                       |

An origin has a scheme and host, with a port if needed, and **no path or trailing slash**. Example: `https://hellostranger-example.vercel.app`. Production startup requires an explicit `CLIENT_ORIGINS`. Add exact Vercel preview origins separately if you want them to connect.

`VITE_SERVER_URL` is public and baked into the frontend at build time. Changing it requires a rebuild/redeploy. No API keys are needed.

This repository's public deployment uses [hellostranger-lovat.vercel.app](https://helloperson.vercel.app) for the frontend and [hellostranger-voice-server.onrender.com](https://hellostranger-voice-server.onrender.com) for the relay. `.env.production` contains only the public relay origin, so a Vercel build connects to the correct service automatically. It contains no secrets. A Vercel environment variable overrides that file if you deploy your own relay.

Production never falls back to a visitor's localhost. A missing or invalid relay URL shows a clear unavailable state without making local-network requests. Development routes Socket.IO through Vite's `/socket.io` proxy, so browser previews only need access to the frontend's port.

## Deploy the server to Render

1. Put the contents of this folder in a Git repository and connect the repo to Render.
2. Create a **Web Service**, choose the Node runtime, and set **Root Directory** to `server`.
3. Set **Build Command** to `npm ci --omit=dev` and **Start Command** to `npm start`.
4. Choose the Free plan for a demo. Set `NODE_VERSION=24`, `NODE_ENV=production`, `TRUST_PROXY_HOPS=1`, and `CLIENT_ORIGINS=https://your-frontend.vercel.app`.
5. Set the health-check path to `/health` and deploy. Copy your service’s public HTTPS URL.

Alternatively, use the included `render.yaml` as a Render Blueprint. Its `CLIENT_ORIGINS` is set to this repository's Vercel origin; replace it for a fork. If this app sits in a subfolder of a larger repository, adjust the Blueprint and dashboard root directory accordingly.

`@ffprobe-installer/ffprobe` installs a native ffprobe executable for the host OS. Keep optional npm dependencies enabled: **do not use `--omit=optional`**. This executable reads audio from stdin to validate the actual clip duration; it never saves an audio file. No system ffmpeg installation, database, or persistent disk is needed.

Render free web services can sleep after inactivity. The frontend reconnects automatically and offers an inline Retry action when it cannot reach the relay; the first connection can take about a minute. Restarts and spin-downs clear the queue and all conversations. See [Render’s Node guide](https://render.com/docs/deploy-node-express-app) and [free service limits](https://render.com/docs/free).

## Deploy the frontend to Vercel

1. Import the same repository into Vercel.
2. Use the root of **this app** as the project root, select **Vite**, and use `npm run build` with output directory `dist`.
3. This repository's `.env.production` already contains its public Render origin. For your own service, replace it or set `VITE_SERVER_URL` in Vercel to the new Render HTTPS URL, without a trailing slash.
4. Deploy. Add the resulting exact Vercel origin to Render’s `CLIENT_ORIGINS` and redeploy/restart the server.
5. If either URL changed, update the opposite service’s environment and redeploy it.

`vercel.json` includes SPA rewrites so direct links to `/terms` and `/privacy` work, plus headers disabling camera, geolocation, and framing. The Socket.IO server must run on Render/Railway/a Node host that supports persistent connections; Vercel hosts only the static frontend. See [Vercel’s Vite guide](https://vercel.com/docs/frameworks/frontend/vite).

Railway also works: select `server` as the root, use `npm ci --omit=dev` / `npm start`, configure the same environment, and use its public HTTPS domain. Set proxy hops according to that host’s actual proxy topology. Railway’s free/trial availability can vary; the included deployment configuration targets Render.

## Using the app

The homepage is one screen: consent, Start, and connection status. Chat keeps the microphone visible in portrait and landscape; only the voice-message list scrolls. If you rename the Vercel domain, update `CLIENT_ORIGINS` on Render and in `render.yaml` to match the new exact origin.

- Confirm 18+, press Start, and allow the microphone. Denial, missing devices, a busy mic, and insecure contexts show recovery guidance.
- The app checks `MediaRecorder.isTypeSupported`. It prefers `audio/webm;codecs=opus`, with `audio/mp4` / AAC as the Safari fallback. Matching selects a format each sender can record **and their partner can play**. Browsers with no mutually playable format remain queued rather than receiving unusable audio.
- Press and hold the mic, then release to send. A quick tap starts recording; another tap stops and sends. Keyboard users can focus the button and use Enter or Space. Cancel discards the current recording. Backgrounding the page also discards an in-progress recording.
- The timer stops automatically at approximately 60 seconds. Target bitrate is 48 kbps. Some browsers ignore it, so a clip also stops early near the size ceiling. Clips over **500 × 1024 bytes** are rejected before sending.
- Playback begins only from a user tap, including on iOS. Only one voice note plays at a time. Each bubble has pause, seek/progress, duration, delivery status, and a new/unplayed marker.
- “Sent” means the other browser accepted the clip into memory, not that the person listened. If delivery confirmation fails, retry uses the same ID; recipients ignore duplicates.
- Next clears the current chat and joins the queue. End clears both peers’ chat and returns you home. A disconnect or a stranger leaving clears the conversation and offers Find new stranger. Reconnection never automatically rejoins or replays old audio.
- Report opens a reason picker, logs fixed report metadata, and ends the chat for both people. There is no audio attachment and no free-text report field.

Microphone access requires **HTTPS**, except on `localhost`. A plain `http://192.168…` LAN URL will not work for mobile microphone testing. Test deployed HTTPS URLs on Android Chrome and iOS Safari. Browser codec support varies by version, so use current browsers. The implementation follows [MediaRecorder support detection](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder/isTypeSupported_static) and [getUserMedia’s secure-context rules](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia).

## How the code fits together

```text
src/
  App.jsx                    Queue, chat, header, and placeholder legal pages
  serverConfig.js            Validates relay origins; prevents production localhost fallback
  audio.js                   Browser audio capabilities and time formatting
  hooks/useChat.js           Socket events, state, delivery receipts, Blob cleanup
  hooks/useRecorder.js       Microphone lifecycle, MediaRecorder, cancellation
  components/                Homepage, connection badge, voice bubble, mic controls, report dialog
  home.css                   Homepage layout and accessible touch controls
  styles.css                 Tailwind + responsive dark theme
server/
  src/index.js               Environment loading and server startup
  src/server.js              Queue, rooms, paired relays, reports, disconnects
  src/audio.js               In-memory audio/container duration inspection
  src/limits.js              Sliding-window limits and shared server constants
  test/                     Node integration tests and synthetic audio fixtures
tests/chat.spec.js            Real two-browser recording and UI tests
tests/mobile.spec.js          Touch controls, rotation, short clips, MP4 peers, and rematching
tests/serverConfig.unit.js    Production and development relay configuration regression checks
vercel.json                   Frontend routing and response headers
render.yaml                   Backend deployment Blueprint
```

The queue is a `Set` of socket IDs. A new arrival is paired with a random compatible waiting socket. The server creates a private room and stores reciprocal partner IDs plus a random session ID. It never accepts a destination/room from the sender. Every chat event is checked against that reciprocal relationship, so an old upload or acknowledgement cannot reach a new stranger.

| Event                          | Direction                 | Purpose                                                       |
| ------------------------------ | ------------------------- | ------------------------------------------------------------- |
| `online:count`                 | Server → all              | Live connection count; contains no identities                 |
| `match:join`                   | Client → server           | Confirm adulthood, send browser capabilities, join queue      |
| `match:waiting`, `match:found` | Server → client           | Queue or matched state; found includes selected recorder type |
| `recording`                    | Paired peers via server   | Recording indicator, scoped to the session                    |
| `voice:send`, `voice:receive`  | Sender → server → partner | Binary clip and metadata, with delivery acknowledgement       |
| `match:next`, `match:end`      | Client → server           | End current chat; optionally requeue                          |
| `session:ended`                | Server → partner          | Clear memory and show departure/report state                  |
| `report`                       | Client → server           | Fixed reason; log socket IDs and end chat                     |

## Limits, privacy, and operational scope

- Matching: **10 attempts per rolling minute per IP**, shared across tabs and reconnects. Already-waiting joins are idempotent. Next counts as another attempt. Reaching the limit after Next still ends the old conversation and shows a cooldown.
- Voice: **10 send attempts per rolling minute per socket**, including retries that need re-delivery. Previously confirmed duplicate IDs return success without sending again. Voice quotas persist across Next and reset on a new socket connection, as specified.
- Audio: maximum 500 KiB, declared duration ≤60 seconds, and actual packet timestamps checked by ffprobe. Up to 250 ms of encoder padding is tolerated at the boundary; the UI shows at most 60 seconds. Invalid, empty, video-containing, non-Opus/AAC, wrong-container, or longer recordings are rejected. Two inspections may run concurrently; busy requests can be retried. Each inspection has a five-second timeout.
- Socket.IO `maxHttpBufferSize` is 800 KiB, which allows a 500 KiB binary clip plus polling/base64 overhead. The application applies the smaller audio cap. Larger transport packets may disconnect the sender.
- A general per-socket event limit reduces recording/status spam. End and Report remain available. Recording indicators expire if a stop notification is lost.
- Exact frontend origins are checked for both polling and WebSocket handshakes. Nonbrowser clients without an Origin may connect; CORS/origin checks are not authentication.
- IP limits use the network address by default. Configure only the known number of trusted proxy hops; an overly broad setting could let users bypass IP quotas with forged forwarded headers. Users on the same NAT share a quota.
- Audio exists only in active browser memory and transient server memory while being inspected or forwarded. There is no audio history, disk upload, database, browser persistence, analytics, or audio logging. Ending a conversation pauses playback, stops microphone tracks, and revokes Blob URLs. IP window records are pruned periodically (within roughly two minutes of inactivity).
- Reports log only `{ event, reason, reporterSocketId, reportedSocketId, at }` to the server’s standard log. Hosting providers control log retention. Reports do **not** ban users or save evidence; there is no moderator dashboard.
- HTTPS protects data in transit in deployment. **This is not end-to-end encrypted**: the relay can process audio. A peer can record what they hear outside the app. The required notice is a description of app storage, not a promise that a stranger cannot capture it.
- This is intentionally a **single-instance, in-memory** service. Do not horizontally scale it without shared matching state and a compatible Socket.IO adapter. Server restarts lose all queue/session state.
- The 18+ gate is self-confirmation. Terms and Privacy are clearly marked placeholders. Replace them and establish real moderation/contact/retention policies before a public launch.

## Checks

```sh
npm run build
npm test
npm run test:browser
```

The server tests use Node’s test runner and real Socket.IO clients. Fixtures are synthetic tones/silence generated with MediaRecorder; they contain no human voices. Tests cover partner-only binary relay, delivery receipts/deduplication, queue cleanup, Next isolation, stale sessions, report logs, origin enforcement, rate limits, invalid formats, and actual duration validation.

Browser tests use an installed Google Chrome with its synthetic microphone flags. No real microphone or camera is captured. If Chrome is not installed, run `npx playwright install chromium`, then set `PLAYWRIGHT_CHANNEL=chromium` before `npm run test:browser` (PowerShell: `$env:PLAYWRIGHT_CHANNEL='chromium'`). Browser tests start their own local services on ports **5174 and 3101**, leaving your normal development services alone. They verify real recording/playback, hold and tap controls, cancellation, report/end/next, age gating, denial instructions, legal routes, mobile overflow, the MP4 recording path, and the automatic recording cutoff. The full suite takes about 85 seconds because one test makes a real minute-long recording. Screenshots and failure traces go in `test-results/` by default. Optional `HELLOSTRANGER_TEST_OUTPUT_DIR` and `HELLOSTRANGER_SCREENSHOT_DIR` environment variables override those artifact locations. `npm run format` reformats the source with Prettier.

Automated desktop Chrome tests do not replace a real iPhone / Android device check, particularly for Safari AAC encoding and operating-system permission settings.


### Optional direct photo sharing

Tap the image icon beside the text composer. Every participant in a two- or
three-person chat must opt in before a WebRTC photo connection is established.
Photos are compressed to JPEG (up to 1280px and 300 KiB), previewed before
sending, hidden until the recipient opens them, and acknowledged individually
for Seen status. No photo bytes travel through the Socket.IO relay or are
persisted by the app. The last 30 photos are held in browser memory for up
to 10 minutes; ending or switching chats, disconnecting, or disabling
photo sharing clears them and closes the direct connections. There is no
lifetime photo limit, but each participant can send 10 per minute.

Direct WebRTC may reveal participants' IP addresses. This implementation uses
STUN without TURN: some restrictive NAT/firewall combinations will fail to
connect; voice and text continue working. The receiver can still save or
screenshot images. No automated content moderation is implemented.
