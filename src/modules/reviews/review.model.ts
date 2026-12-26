import { ObjectId } from "mongodb";
import { db } from "../../config/db.ts";

export interface Review {
  _id?: ObjectId;
  orderId: ObjectId;
  reviewerId: ObjectId;
  sellerId: ObjectId;
  listingId: ObjectId;
  rating: number;
  comment: string;
  // Removed by an admin. Kept so the order cannot be reviewed again.
  isRemoved?: boolean;
  createdAt: Date;
}

export const reviewCollection = db.collection<Review>("reviews");

// The database itself refuses a second review for one order.
export const setupReviewIndexes = async () => {
  await reviewCollection.createIndex({ orderId: 1 }, { unique: true });
  await reviewCollection.createIndex({ sellerId: 1, createdAt: -1 });
  await reviewCollection.createIndex({ reviewerId: 1 });
};
