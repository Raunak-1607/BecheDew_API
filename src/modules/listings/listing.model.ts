import { ObjectId } from "mongodb";
import { db } from "../../config/db.ts";

export type ListingStatus =
  | "pending"
  | "approved"
  | "active"
  | "rejected"
  | "sold";

export type ListingCondition = "new" | "like-new" | "used" | "refurbished";

export interface Listing {
  _id?: ObjectId;
  title: string;
  description: string;
  images: string[];
  price: number;
  previousPrice: number | null;
  categoryId: ObjectId;
  condition: ListingCondition;
  location: string;
  sellerId: ObjectId;
  status: ListingStatus;
  isFeatured: boolean;
  views: number;
  isDeleted: boolean;
  // Set while a buyer is on the payment page.
  reservedOrderId?: ObjectId;
  reservedUntil?: Date;
  soldOrderId?: ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export const listingCollection = db.collection<Listing>("listings");

// What buyers can see.
export const publicStatuses: ListingStatus[] = ["approved", "active"];
