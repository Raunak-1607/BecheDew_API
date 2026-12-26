import { ObjectId, type Filter } from "mongodb";
import { db } from "../../config/db.ts";
import { userCollection, type User } from "./user.model.ts";

export class AdminError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const listFields = {
  name: 1,
  email: 1,
  businessName: 1,
  businessDescription: 1,
  nidOrDocument: 1,
  sellerStatus: 1,
  sellerAppliedAt: 1,
  isBanned: 1,
} as const;

const loadUsers = async (search: string) => {
  const filter: Filter<User> = { role: "user" };
  if (search) {
    const pattern = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { name: { $regex: pattern, $options: "i" } },
      { email: { $regex: pattern, $options: "i" } },
    ];
  }
  return userCollection
    .find(filter, { projection: { name: 1, email: 1, isBanned: 1 } })
    .sort({ createdAt: -1 })
    .toArray();
};

const loadSellers = async (status: string) => {
  const filter: Filter<User> = { role: "seller" };
  if (
    status === "pending" ||
    status === "approved" ||
    status === "rejected"
  ) {
    filter.sellerStatus = status;
  }
  return userCollection
    .find(filter, { projection: listFields })
    .sort({ createdAt: -1 })
    .toArray();
};

const findTarget = async (id: string) => {
  const user = ObjectId.isValid(id)
    ? await userCollection.findOne({ _id: new ObjectId(id) })
    : null;

  if (!user) throw new AdminError(404, "User not found.");
  if (user.role === "admin") {
    throw new AdminError(403, "Admin accounts cannot be changed here.");
  }
  return user;
};

const update = async (user: User, changes: Partial<User>) => {
  await userCollection.updateOne(
    { _id: user._id! },
    { $set: { ...changes, updatedAt: new Date() } }
  );
};

const setBanned = async (id: string, isBanned: boolean) => {
  const user = await findTarget(id);
  await update(user, { isBanned });
  // Ends BetterAuth sessions, so a banned user cannot get a new token.
  if (isBanned) {
    await db.collection("session").deleteMany({ userId: user._id });
  }
};

const promoteToSeller = async (id: string) => {
  const user = await findTarget(id);
  if (user.role !== "user") {
    throw new AdminError(409, "Only buyer accounts can be promoted.");
  }
  if (user.isBanned) {
    throw new AdminError(409, "Unban this user first.");
  }
  await update(user, { role: "seller", sellerStatus: "approved" });
};

const reviewSeller = async (id: string, decision: unknown) => {
  if (decision !== "approve" && decision !== "reject") {
    throw new AdminError(400, "Decision must be approve or reject.");
  }
  const user = await findTarget(id);
  if (
    user.role !== "seller" ||
    user.sellerStatus !== "pending" ||
    !user.sellerAppliedAt
  ) {
    throw new AdminError(409, "There is no application waiting for review.");
  }
  await update(user, {
    sellerStatus: decision === "approve" ? "approved" : "rejected",
  });
};

const suspendSeller = async (id: string) => {
  const user = await findTarget(id);
  if (user.role !== "seller") {
    throw new AdminError(409, "This account is not a seller.");
  }
  await setBanned(id, true);
};

export default {
  loadUsers,
  loadSellers,
  setBanned,
  promoteToSeller,
  reviewSeller,
  suspendSeller,
};
