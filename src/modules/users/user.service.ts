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

export default {
  loadAllUsers,
  loadUserById,
  loadUserByEmail,
  createUser,
  updateUser,
};
