import { MongoClient } from "mongodb";
import "dotenv/config";

const uri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017";
const dbName = process.env.DB_NAME || "bechedawDB";

const client = new MongoClient(uri);

export async function connectToMongoDB() {
  try {
    await client.connect();
    console.log("Successfully connected to MongoDB!");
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
