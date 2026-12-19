# Validation

Verified locally on Windows with Node.js 24.19.0 and installed desktop Google Chrome 159.

- `npm run build`: passed; production Vite assets generated.
- `npm test`: **14 passed**. Real Socket.IO clients cover matching, session isolation, disconnects, reporting, rolling IP/socket quotas, binary delivery/deduplication, exact-origin checks, actual audio validation, MP4 fallback, and full-size 500 KiB clips over WebSocket and polling.
- `npm run test:browser`: **6 passed**. Two real browser clients use a synthetic microphone to exercise age gating, permission denial, queue/matching, tap and hold recording, cancellation, recording indicators, user-initiated playback, unplayed markers, Next, Report, End, legal routes, responsive layouts, MP4/AAC recording, and the real 60-second automatic recording cutoff.
- Desktop and mobile screenshots saved alongside the app folder.

The tests use synthetic audio, not recordings of people. The real-duration browser test takes about a minute; the full browser suite takes about 85 seconds on this machine.

The MP4 path was exercised with Chrome's real AAC encoder. Physical Android Chrome and iOS Safari devices, Vercel/Render production hosting, and production moderation have not been tested or deployed. The included README explains device checks, environment configuration, deployment, single-instance limits, and the placeholder policy pages.
