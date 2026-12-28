import { ObjectId } from "mongodb";
import { db } from "../../config/db.ts";
import { userCollection } from "../users/user.model.ts";

export type ApplicationStatus = "pending" | "approved" | "rejected";

export interface SellerApplication {
  _id?: ObjectId;
  userId: ObjectId;
  businessName: string;
  businessDescription: string;
  nidOrDocument: string;
  status: ApplicationStatus;
  reviewedBy: ObjectId | null;
  reviewedAt: Date | null;
  createdAt: Date;
}

export const applicationCollection =
  db.collection<SellerApplication>("sellerApplications");

// Applications used to be stored on the user. Copies the ones that are not
// in this collection yet, so it is safe to run on every start.
const copyOldApplications = async () => {
  const users = await userCollection
    .find({ role: "seller", sellerAppliedAt: { $exists: true } })
    .toArray();
  for (const user of users) {
    if (!user.sellerAppliedAt || !user.sellerStatus) continue;
    await applicationCollection.updateOne(
      { userId: user._id },
      {
        $setOnInsert: {
          businessName: user.businessName ?? "",
          businessDescription: user.businessDescription ?? "",
          nidOrDocument: user.nidOrDocument ?? "",
          status: user.sellerStatus,
          reviewedBy: null,
          reviewedAt: null,
          createdAt: user.sellerAppliedAt,
        },
      },
      { upsert: true }
    );
  }
};

export const setupSellerApplications = async () => {
  await applicationCollection.createIndex({ userId: 1, createdAt: -1 });
  await applicationCollection.createIndex({ status: 1, createdAt: -1 });
  // The database itself refuses a second pending application.
  await applicationCollection.createIndex(
    { userId: 1 },
    {
      name: "one_pending_per_user",
      unique: true,
      partialFilterExpression: { status: "pending" },
    }
  );
  await copyOldApplications();
};
