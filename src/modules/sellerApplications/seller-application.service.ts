import { ObjectId } from "mongodb";
import { HttpError } from "../../platform/http.ts";
import { userCollection } from "../users/user.model.ts";
import {
  applicationCollection,
  type SellerApplication,
} from "./seller-application.model.ts";

// What the applicant sees. The document link is left out.
const toPublic = (application: SellerApplication) => ({
  status: application.status,
  businessName: application.businessName,
  businessDescription: application.businessDescription,
  createdAt: application.createdAt,
});

const findApplicant = async (userId: string) => {
  const user = ObjectId.isValid(userId)
    ? await userCollection.findOne({ _id: new ObjectId(userId) })
    : null;
  if (!user) throw new HttpError(404, "User not found.");
  if (user.isBanned) throw new HttpError(403, "This account is banned.");
  return user;
};

const findLatest = async (userId: ObjectId) => {
  const [latest] = await applicationCollection
    .find({ userId })
    .sort({ createdAt: -1 })
    .limit(1)
    .toArray();
  return latest ?? null;
};

const loadMyApplication = async (userId: string) => {
  const user = await findApplicant(userId);
  const application = await findLatest(user._id);

  // Also covers buyers whom an admin promoted without an application.
  if (user.role === "seller" && user.sellerStatus === "approved") {
    return {
      status: "approved" as const,
      businessName: user.businessName || application?.businessName || user.name,
      businessDescription:
        user.businessDescription || application?.businessDescription || "",
      createdAt: application?.createdAt ?? user.updatedAt,
    };
  }
  return application ? toPublic(application) : null;
};

const submitApplication = async (
  userId: string,
  payload: Record<string, unknown>
) => {
  const text = (value: unknown) =>
    typeof value === "string" ? value.trim() : "";
  const businessName = text(payload.businessName);
  const businessDescription = text(payload.businessDescription);
  const nidOrDocument = text(payload.nidOrDocument);

  if (businessName.length < 2 || businessName.length > 100) {
    throw new HttpError(400, "Business name must be 2 to 100 characters.");
  }
  if (businessDescription.length < 10 || businessDescription.length > 1000) {
    throw new HttpError(
      400,
      "Business description must be 10 to 1000 characters."
    );
  }
  if (!/^https?:\/\/\S+$/i.test(nidOrDocument)) {
    throw new HttpError(400, "Upload a photo of your NID or document.");
  }

  const user = await findApplicant(userId);
  if (user.role === "admin") {
    throw new HttpError(403, "Admin accounts cannot become sellers.");
  }
  if (user.role === "seller" && user.sellerStatus === "approved") {
    throw new HttpError(409, "You are already an approved seller.");
  }

  // Status and owner are set here, never taken from the request.
  const application: SellerApplication = {
    userId: user._id,
    businessName,
    businessDescription,
    nidOrDocument,
    status: "pending",
    reviewedBy: null,
    reviewedAt: null,
    createdAt: new Date(),
  };
  try {
    await applicationCollection.insertOne(application);
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      throw new HttpError(
        409,
        "Your application is already waiting for review."
      );
    }
    throw err;
  }

  // A buyer stays a buyer until approval. A rejected seller is pending again.
  if (user.role === "seller") {
    await userCollection.updateOne(
      { _id: user._id },
      { $set: { sellerStatus: "pending", updatedAt: new Date() } }
    );
  }
  return toPublic(application);
};

export default { loadMyApplication, submitApplication };
