
const mongoose = require('mongoose');

/**
 * Opens a MongoDB connection using MONGO_URI (falls back to local MongoDB)
 * and exits the process on failure so the app never runs without a database.
 * @returns {Promise<import('mongoose').Connection>}
 */
const connectDb = async () => {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/connectify';
  try {
    await mongoose.connect(uri);
    console.log('MongoDB connected');
    return mongoose.connection;
  } catch (error) {
    console.error('MongoDB connection failed:', error.message);
    process.exit(1);
  }
};

module.exports = connectDb;
