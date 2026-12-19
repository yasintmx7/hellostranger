import 'dotenv/config';
import { createChatServer } from './server.js';

const origins = (process.env.CLIENT_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
if (process.env.NODE_ENV === 'production' && !process.env.CLIENT_ORIGINS) {
  throw new Error('Set CLIENT_ORIGINS to your exact frontend origin before deploying.');
}
const proxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 0);
if (!Number.isInteger(proxyHops) || proxyHops < 0 || proxyHops > 5)
  throw new Error('Invalid TRUST_PROXY_HOPS');

const chat = createChatServer({ origins, proxyHops });
chat.httpServer.listen(Number(process.env.PORT ?? 3001), '0.0.0.0', () => {
  console.log(`hellostranger realtime server listening on port ${process.env.PORT ?? 3001}`);
});
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, async () => {
    await chat.close();
    process.exit(0);
  });
}
