import { ObjectId } from "mongodb";
import { db } from "../../config/db.ts";

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "refunded";

export type PaymentStatus = "unpaid" | "paid" | "failed" | "refunded";

export interface Order {
  _id?: ObjectId;
  orderCode: string;
  buyerId: ObjectId;
  sellerId: ObjectId;
  listingId: ObjectId;
  // Kept so history survives listing edits and deletes.
  listingSnapshot: { title: string; image: string };
  amount: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  shippingAddress: string;
  phone: string;
  transactionId?: string;
  // Dates for the order timeline.
  paidAt?: Date;
  shippedAt?: Date;
  deliveredAt?: Date;
  cancelledAt?: Date;
  refundedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export const orderCollection = db.collection<Order>("orders");
