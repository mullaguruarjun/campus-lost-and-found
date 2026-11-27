/**
 * server.js — entry point.
 * Order matters: environment -> database -> HTTP listener.
 */
require('dotenv').config();

const app = require('./src/app');
const connectDB = require('./src/config/db');

const PORT = Number(process.env.PORT) || 5000;

async function start() {
  try {
    await connectDB();
  } catch (error) {
    // The HTTP server still boots so /api/health can report the problem and the
    // UI can show a readable message instead of a dead page.
    console.error('\n[db] Could not connect to MongoDB:', error.message);
    console.error('[db] Check MONGO_URI in .env and that your IP is allowed in Atlas.');
    console.error('[db] Database-backed routes will answer 503 until the connection succeeds.\n');
  }

  app.listen(PORT, () => {
    console.log(`\n  Campus Lost & Found Portal`);
    console.log(`  http://localhost:${PORT}\n`);
  });
}

process.on('unhandledRejection', (reason) => {
  console.error('[fatal] Unhandled promise rejection:', reason);
});

start();
