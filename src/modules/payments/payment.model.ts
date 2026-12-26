import { ObjectId } from "mongodb";
import { db } from "../../config/db.ts";

export interface Payment {
  _id?: ObjectId;
  orderId: ObjectId;
  // Stripe Checkout Session id.
  transactionId: string;
  paymentIntentId?: string;
  amount: number;
  method: "stripe";
  status: "pending" | "paid" | "failed" | "refunded";
  createdAt: Date;
  updatedAt: Date;
}

export const paymentCollection = db.collection<Payment>("payments");

// The database itself refuses a second successful payment for one order.
export const setupPaymentIndexes = async () => {
  await paymentCollection.createIndex({ transactionId: 1 }, { unique: true });
  await paymentCollection.createIndex(
    { orderId: 1 },
    { unique: true, partialFilterExpression: { status: "paid" } }
  );
};
