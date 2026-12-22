import { app } from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { startUptimeWorker } from './workers/uptimeWorker.js';

async function start(): Promise<void> {
  await connectDB();
  startUptimeWorker();
  app.listen(env.PORT, () => {
    console.log(`Server listening on port ${env.PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
