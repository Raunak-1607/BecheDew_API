import { MongoClient } from "mongodb";
import "dotenv/config";

const uri = process.env.MONGODB_URI;
const dbName = process.env.DB_NAME || "bechedew";

if (!uri) {
  throw new Error("MONGODB_URI is missing in environment variables.");
}

const client = new MongoClient(uri);

export async function connectToMongoDB() {
  try {
    await client.connect();
    console.log("You successfully connected to MongoDB!");
    return client;
  } catch (err) {
    console.dir(err);
  }
}

export const db = client.db(dbName);

// Call this only when your application terminates
export async function disconnectFromMongoDB() {
  await client.close();
}
