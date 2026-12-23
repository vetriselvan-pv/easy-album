import mongoose from 'mongoose';
import { env } from './env';

export const connectDB = async () => {
  await mongoose.connect(env.MONGODB_URI, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
  });
};
