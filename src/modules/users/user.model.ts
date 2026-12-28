import { ObjectId } from "mongodb";
import { db } from "../../config/db.ts";

export type UserRole = "admin" | "user" | "seller";
export type SellerStatus = "pending" | "approved" | "rejected" | null;

export interface User {
  _id?: ObjectId;
  name: string;
  email: string;
  password?: string;
  profileImage?: string;
  image?: string;
  phone?: string;
  address?: string;
  role: UserRole;
  sellerStatus: SellerStatus;
  businessName?: string;
  businessDescription?: string;
  // Old fields. Applications now live in sellerApplications.
  nidOrDocument?: string;
  sellerAppliedAt?: Date;
  isBanned: boolean;
  // Ids of saved listings.
  wishlist: ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

export const userCollection = db.collection<User>("users");
