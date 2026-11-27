const mongoose = require('mongoose');

mongoose.set('strictQuery', true);

/**
 * Single place where the ODM is configured.
 * serverSelectionTimeoutMS keeps a wrong URI from hanging the process for 30 s.
 */
async function connectDB() {
  const uri = process.env.MONGO_URI || process.env.MONGODB_URI;

  if (!uri) {
    throw new Error('MONGO_URI is not set. Copy .env.example to .env and add your connection string.');
  }

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 45000,
  });

  console.log(`[db] connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
  return mongoose.connection;
}

module.exports = connectDB;
