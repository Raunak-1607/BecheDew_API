import { ObjectId } from "mongodb";
import { HttpError } from "../../platform/http.ts";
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

// The fields people may edit, and what each one accepts.
const profileRules = {
  name: {
    isValid: (value: string) => value.length >= 2 && value.length <= 100,
    message: "Name must be 2 to 100 characters.",
  },
  phone: {
    isValid: (value: string) => !value || /^\+?[0-9 -]{7,20}$/.test(value),
    message: "Enter a valid phone number.",
  },
  address: {
    isValid: (value: string) => value.length <= 300,
    message: "Address must be 300 characters or less.",
  },
  profileImage: {
    isValid: (value: string) =>
      !value || (/^https?:\/\/\S+$/i.test(value) && value.length <= 500),
    message: "Upload a valid profile image.",
  },
  businessName: {
    isValid: (value: string) => value.length <= 100,
    message: "Business name must be 100 characters or less.",
  },
  businessDescription: {
    isValid: (value: string) => value.length <= 1000,
    message: "Business description must be 1000 characters or less.",
  },
};

const updateUser = async (id: string, payload: Record<string, unknown>) => {
  if (!ObjectId.isValid(id)) return null;

  // Anything that is not in the rules, such as role, is ignored.
  const changes: Partial<User> = {};
  for (const [key, rule] of Object.entries(profileRules)) {
    const value = payload[key];
    if (value === undefined) continue;
    if (typeof value !== "string" || !rule.isValid(value.trim())) {
      throw new HttpError(400, rule.message);
    }
    changes[key as keyof typeof profileRules] = value.trim();
  }
  // BetterAuth keeps its own copy of the picture for the session.
  if (changes.profileImage !== undefined) changes.image = changes.profileImage;

  return userCollection.findOneAndUpdate(
    { _id: new ObjectId(id) },
    { $set: { ...changes, updatedAt: new Date() } },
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
