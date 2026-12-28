import { ObjectId, type Filter } from "mongodb";
import { db } from "../../config/db.ts";
import { applicationCollection } from "../sellerApplications/seller-application.model.ts";
import { userCollection, type User } from "./user.model.ts";

export class AdminError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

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

// Sellers, plus buyers whose application is waiting for review.
const loadSellers = async (status: string) => {
  const waiting = await applicationCollection
    .find({ status: "pending" })
    .toArray();
  const applicants: Filter<User> = {
    role: "user",
    _id: { $in: waiting.map((item) => item.userId) },
  };
  const isFilter =
    status === "pending" || status === "approved" || status === "rejected";
  const sellers: Filter<User> = isFilter
    ? { role: "seller", sellerStatus: status }
    : { role: "seller" };

  const users = await userCollection
    .find(
      status === "approved" || status === "rejected"
        ? sellers
        : { $or: [sellers, applicants] }
    )
    .sort({ createdAt: -1 })
    .toArray();

  // Oldest first, so the latest application of each user wins.
  const applications = await applicationCollection
    .find({ userId: { $in: users.map((user) => user._id) } })
    .sort({ createdAt: 1 })
    .toArray();
  const latest = new Map(
    applications.map((item) => [String(item.userId), item])
  );

  return users.map((user) => {
    const application = latest.get(String(user._id));
    const isApproved = user.sellerStatus === "approved";
    const businessName = [user.businessName, application?.businessName];
    const description = [
      user.businessDescription,
      application?.businessDescription,
    ];
    // Approved sellers can edit their profile. Others show what they sent.
    if (!isApproved) {
      businessName.reverse();
      description.reverse();
    }
    return {
      _id: user._id,
      name: user.name,
      email: user.email,
      isBanned: user.isBanned,
      isBuyer: user.role === "user",
      businessName: businessName.find(Boolean) ?? "",
      businessDescription: description.find(Boolean) ?? "",
      nidOrDocument: application?.nidOrDocument ?? "",
      sellerStatus: user.role === "user" ? "pending" : user.sellerStatus,
      sellerAppliedAt: application?.createdAt,
    };
  });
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

// Closes the waiting application. Returns null when there is none.
const closeApplication = (
  userId: ObjectId,
  status: "approved" | "rejected",
  adminId: string
) =>
  applicationCollection.findOneAndUpdate(
    { userId, status: "pending" },
    {
      $set: {
        status,
        reviewedBy: new ObjectId(adminId),
        reviewedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );

const promoteToSeller = async (id: string, adminId: string) => {
  const user = await findTarget(id);
  if (user.role !== "user") {
    throw new AdminError(409, "Only buyer accounts can be promoted.");
  }
  if (user.isBanned) {
    throw new AdminError(409, "Unban this user first.");
  }
  const application = await closeApplication(user._id, "approved", adminId);
  await update(user, {
    role: "seller",
    sellerStatus: "approved",
    ...(application && {
      businessName: application.businessName,
      businessDescription: application.businessDescription,
    }),
  });
};

const reviewSeller = async (id: string, decision: unknown, adminId: string) => {
  if (decision !== "approve" && decision !== "reject") {
    throw new AdminError(400, "Decision must be approve or reject.");
  }
  const user = await findTarget(id);
  if (user.isBanned) {
    throw new AdminError(409, "Unban this user first.");
  }
  const application = await closeApplication(
    user._id,
    decision === "approve" ? "approved" : "rejected",
    adminId
  );
  if (!application) {
    throw new AdminError(409, "There is no application waiting for review.");
  }

  if (decision === "approve") {
    await update(user, {
      role: "seller",
      sellerStatus: "approved",
      businessName: application.businessName,
      businessDescription: application.businessDescription,
    });
  } else if (user.role === "seller") {
    // A rejected buyer simply stays a buyer.
    await update(user, { sellerStatus: "rejected" });
  }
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
