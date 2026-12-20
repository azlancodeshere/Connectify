







/**
 * Local development helper: boots an in-memory MongoDB, points MONGO_URI at it,
 * then starts the real server. Data is wiped whenever the process stops.
 * Run with: npm run dev:local
 */
const { MongoMemoryServer } = require('mongodb-memory-server');

(async () => {
  const mongo = await MongoMemoryServer.create();
  process.env.MONGO_URI = mongo.getUri('connectify');
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'local-preview-secret';
  process.env.PORT = process.env.PORT || '5000';
  process.env.CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

  console.log('🧪 Temporary in-memory MongoDB started (data resets on stop).');
  require('./server');

  const shutdown = async () => {
    await mongo.stop().catch(() => {});
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
})();
