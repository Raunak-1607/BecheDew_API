import { ObjectId } from "mongodb";
import { userCollection, type User, type UserRole } from "./user.model.ts";

// Never returned by the general user routes.
const hiddenFields = { password: 0, nidOrDocument: 0 } as const;

const loadAllUsers = async (): Promise<User[]> => {
  return userCollection.find({}, { projection: hiddenFields }).toArray();
};

const loadUserById = async (id: string): Promise<User | null> => {
  if (!ObjectId.isValid(id)) return null;
  return userCollection.findOne(
    { _id: new ObjectId(id) },
    { projection: hiddenFields }
  );
};

const loadUserByEmail = async (email: string): Promise<User | null> => {
  return userCollection.findOne(
    { email: email.toLowerCase().trim() },
    { projection: hiddenFields }
  );
};

const createUser = async (payload: Partial<User>) => {
  const email = payload.email?.toLowerCase().trim();
  if (!email || !payload.name?.trim()) {
    throw new Error("Name and email are required.");
  }

  const existing = await userCollection.findOne({ email });
  if (existing) {
    throw new Error("User with this email already exists.");
  }

  // Public creation allows 'user' or 'seller' only (never 'admin')
  const role: UserRole = payload.role === "seller" ? "seller" : "user";
  const now = new Date();

  const newUser: User = {
    name: payload.name.trim(),
    email,
    profileImage: payload.profileImage ?? "",
    phone: payload.phone ?? "",
    address: payload.address ?? "",
    role,
    sellerStatus: role === "seller" ? "pending" : null,
    businessName: payload.businessName ?? "",
    businessDescription: payload.businessDescription ?? "",
    isBanned: false,
    wishlist: [],
    createdAt: now,
    updatedAt: now,
  };

  const result = await userCollection.insertOne(newUser);
  return { _id: result.insertedId, ...newUser };
};

const updateUser = async (id: string, payload: Partial<User>) => {
  if (!ObjectId.isValid(id)) return null;

  const allowedUpdates: Partial<User> = {
    ...(payload.name !== undefined ? { name: payload.name.trim() } : {}),
    ...(payload.profileImage !== undefined
      ? { profileImage: payload.profileImage }
      : {}),
    ...(payload.phone !== undefined ? { phone: payload.phone } : {}),
    ...(payload.address !== undefined ? { address: payload.address } : {}),
    ...(payload.businessName !== undefined
      ? { businessName: payload.businessName }
      : {}),
    ...(payload.businessDescription !== undefined
      ? { businessDescription: payload.businessDescription }
      : {}),
    updatedAt: new Date(),
  };

  return userCollection.findOneAndUpdate(
    { _id: new ObjectId(id) },
    { $set: allowedUpdates },
    { returnDocument: "after", projection: hiddenFields }
  );
};

export type SellerApplicationInput = {
  businessName?: unknown;
  businessDescription?: unknown;
  nidOrDocument?: unknown;
};

export class SellerApplicationError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const toApplication = (user: User) => {
  if (!user.sellerAppliedAt || !user.sellerStatus) return null;
  return {
    status: user.sellerStatus,
    businessName: user.businessName ?? "",
    businessDescription: user.businessDescription ?? "",
    createdAt: user.sellerAppliedAt,
  };
};

const findSeller = async (id: string) => {
  const user = ObjectId.isValid(id)
    ? await userCollection.findOne({ _id: new ObjectId(id) })
    : null;

  if (!user) throw new SellerApplicationError(404, "User not found.");
  if (user.isBanned) {
    throw new SellerApplicationError(403, "This account is banned.");
  }
  if (user.role !== "seller") {
    throw new SellerApplicationError(403, "Only sellers can apply.");
  }
  return user;
};

const loadSellerApplication = async (id: string) => {
  return toApplication(await findSeller(id));
};

const submitSellerApplication = async (
  id: string,
  payload: SellerApplicationInput
) => {
  const text = (value: unknown) =>
    typeof value === "string" ? value.trim() : "";
  const businessName = text(payload.businessName);
  const businessDescription = text(payload.businessDescription);
  const nidOrDocument = text(payload.nidOrDocument);

  if (businessName.length < 2 || businessName.length > 100) {
    throw new SellerApplicationError(
      400,
      "Business name must be 2 to 100 characters."
    );
  }
  if (businessDescription.length < 10 || businessDescription.length > 1000) {
    throw new SellerApplicationError(
      400,
      "Business description must be 10 to 1000 characters."
    );
  }
  if (!/^https?:\/\/\S+$/i.test(nidOrDocument)) {
    throw new SellerApplicationError(
      400,
      "Enter a valid link to your NID or document."
    );
  }

  const user = await findSeller(id);
  if (user.sellerStatus === "approved") {
    throw new SellerApplicationError(409, "You are already an approved seller.");
  }
  if (user.sellerStatus === "pending" && user.sellerAppliedAt) {
    throw new SellerApplicationError(
      409,
      "Your application is already waiting for review."
    );
  }

  const now = new Date();
  // Only these fields come from the request. Status is set by the server.
  const updates: Partial<User> = {
    businessName,
    businessDescription,
    nidOrDocument,
    sellerStatus: "pending",
    sellerAppliedAt: now,
    updatedAt: now,
  };
  await userCollection.updateOne({ _id: user._id }, { $set: updates });

  return toApplication({ ...user, ...updates });
};

export default {
  loadSellerApplication,
  submitSellerApplication,
  loadAllUsers,
  loadUserById,
  loadUserByEmail,
  createUser,
  updateUser,
};
