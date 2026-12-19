# Validation

Verified locally on Windows with Node.js 24.19.0 and installed desktop Google Chrome 159.

- `npm run build`: passed; production Vite assets generated.
- `npm test`: **18 passed**: 14 real Socket.IO integration tests and 4 relay-configuration regressions. Coverage includes matching, session isolation, disconnects, reporting, rolling IP/socket quotas, binary delivery/deduplication, exact-origin checks, actual audio validation, MP4 fallback, and full-size 500 KiB clips over WebSocket and polling. Configuration checks prevent missing, insecure, or local production relay URLs.
- `npm run test:browser`: **12 passed**. Two real browser clients use a synthetic microphone to exercise age gating, permission denial, queue/matching, tap and hold recording, cancellation, recording indicators, user-initiated playback, unplayed markers, Next, Report, End, legal routes, responsive layouts, MP4/AAC recording, and the real 60-second automatic recording cutoff. New checks verify inline Retry recovery and that an unconfigured production build never tries a visitor's localhost.
- Desktop and mobile screenshots saved alongside the app folder.

The tests use synthetic audio, not recordings of people. The real-duration browser test takes about a minute; the full browser suite takes about 85 seconds on this machine.

The MP4 path was exercised with Chrome's real AAC encoder. Physical Android Chrome and iOS Safari devices and production moderation have not been tested. The included README explains device checks, environment configuration, deployment, single-instance limits, and the placeholder policy pages.

## Mobile verification

Chromium mobile touch emulation covers tap and hold recording, cancellation, rematching after Next, a delayed microphone, MP4-only peer negotiation, seeking before playback, and protection from a second finger ending a held recording. Home and chat controls fit short portrait and landscape screens; only the message list scrolls. Short voice clips show a nonzero duration.

The live relay origin was updated for `https://helloperson.vercel.app`; the retired Vercel hostname is no longer allowed. The public relay health endpoint and both allowed and rejected origin handshakes were checked. Test audio was sent only between isolated test sessions confirmed to share the same private match.

These are browser-emulation checks. Physical iPhone Safari and Android hardware checks remain separate.
