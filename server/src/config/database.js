import mongoose from "mongoose";

export async function connectDatabase(uri) {
  if (typeof uri !== "string" || !/^mongodb(?:\+srv)?:\/\//.test(uri)) {
    throw new Error("A MongoDB connection URI is required");
  }
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
    bufferCommands: false,
  });
  return mongoose.connection;
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
}
