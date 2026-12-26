import { ObjectId, type Document, type Filter, type Sort } from "mongodb";
import { db } from "../../config/db.ts";
import { HttpError } from "../../platform/http.ts";
import { categoryCollection } from "../categories/category.model.ts";
import { userCollection } from "../users/user.model.ts";
import {
  listingCollection,
  type Listing,
  type ListingCondition,
  type ListingStatus,
} from "./listing.model.ts";

const conditions: ListingCondition[] = [
  "new",
  "like-new",
  "used",
  "refurbished",
];

type Payload = Record<string, unknown>;

// Only these fields are ever taken from the request.
const readPayload = async (payload: Payload) => {
  const text = (value: unknown) =>
    typeof value === "string" ? value.trim() : "";
  const title = text(payload.title);
  const description = text(payload.description);
  const location = text(payload.location);
  const categoryId = text(payload.categoryId);
  const condition = payload.condition as ListingCondition;
  const price = Number(payload.price);
  const images = Array.isArray(payload.images) ? payload.images.map(text) : [];

  if (title.length < 5 || title.length > 120) {
    throw new HttpError(400, "Title must be 5 to 120 characters.");
  }
  if (description.length < 20 || description.length > 3000) {
    throw new HttpError(400, "Description must be 20 to 3000 characters.");
  }
  if (!conditions.includes(condition)) {
    throw new HttpError(400, "Please select a condition.");
  }
  if (!Number.isFinite(price) || price <= 0) {
    throw new HttpError(400, "Price must be greater than 0.");
  }
  if (!location) throw new HttpError(400, "Location is required.");
  if (
    images.length < 1 ||
    images.length > 5 ||
    !images.every((url) => /^https?:\/\/\S+$/i.test(url))
  ) {
    throw new HttpError(400, "Add 1 to 5 valid image URLs.");
  }

  const category = ObjectId.isValid(categoryId)
    ? await categoryCollection.findOne({
        _id: new ObjectId(categoryId),
        isActive: true,
      })
    : null;
  if (!category) throw new HttpError(400, "Please select a category.");

  return {
    title,
    description,
    location,
    condition,
    price,
    images,
    categoryId: category._id,
  };
};

const withCategoryNames = async (listings: Listing[]) => {
  const categories = await categoryCollection.find({}).toArray();
  const names = new Map(categories.map((c) => [String(c._id), c.name]));
  return listings.map((listing) => ({
    ...listing,
    categoryName: names.get(String(listing.categoryId)) ?? "",
  }));
};

const findListing = async (id: string, sellerId?: string) => {
  const listing = ObjectId.isValid(id)
    ? await listingCollection.findOne({
        _id: new ObjectId(id),
        isDeleted: { $ne: true },
      })
    : null;

  // Someone else's listing looks the same as a missing one.
  if (!listing || (sellerId && String(listing.sellerId) !== sellerId)) {
    throw new HttpError(404, "Listing not found.");
  }
  return listing;
};

const hasActiveOrder = async (listingId: ObjectId) => {
  const total = await db.collection("orders").countDocuments({
    listingId,
    status: { $in: ["confirmed", "shipped", "delivered"] },
  });
  return total > 0;
};

const createListing = async (sellerId: string, payload: Payload) => {
  const values = await readPayload(payload);
  const now = new Date();
  const listing: Listing = {
    ...values,
    sellerId: new ObjectId(sellerId),
    previousPrice: null,
    status: "pending",
    isFeatured: false,
    views: 0,
    isDeleted: false,
    createdAt: now,
    updatedAt: now,
  };
  const result = await listingCollection.insertOne(listing);
  return { ...listing, _id: result.insertedId };
};

const loadSellerListings = async (sellerId: string) => {
  const listings = await listingCollection
    .find({ sellerId: new ObjectId(sellerId), isDeleted: { $ne: true } })
    .sort({ createdAt: -1 })
    .toArray();
  return withCategoryNames(listings);
};

const updateListing = async (
  id: string,
  sellerId: string,
  payload: Payload
) => {
  const listing = await findListing(id, sellerId);
  if (listing.status === "sold") {
    throw new HttpError(409, "A sold listing cannot be edited.");
  }

  const values = await readPayload(payload);
  const priceChanged = values.price !== listing.price;
  const titleChanged = values.title !== listing.title;
  if ((priceChanged || titleChanged) && (await hasActiveOrder(listing._id))) {
    throw new HttpError(
      409,
      "Price and title are locked while an order is active."
    );
  }

  // Changed content goes back to the admin. A price change alone does not.
  const contentChanged =
    titleChanged ||
    values.description !== listing.description ||
    String(values.categoryId) !== String(listing.categoryId) ||
    values.images.join() !== listing.images.join();

  const changes: Partial<Listing> = {
    ...values,
    ...(values.price < listing.price ? { previousPrice: listing.price } : {}),
    ...(values.price > listing.price ? { previousPrice: null } : {}),
    ...(contentChanged || listing.status === "rejected"
      ? { status: "pending" as const, isFeatured: false }
      : {}),
    updatedAt: new Date(),
  };
  await listingCollection.updateOne({ _id: listing._id }, { $set: changes });
  return { ...listing, ...changes };
};

// Soft delete, so past orders keep their history.
const deleteListing = async (id: string, sellerId: string) => {
  const listing = await findListing(id, sellerId);
  await listingCollection.updateOne(
    { _id: listing._id },
    { $set: { isDeleted: true, updatedAt: new Date() } }
  );
};

const loadAllListings = async (query: {
  search: string;
  status: string;
  sort: string;
}) => {
  const filter: Filter<Document> = { isDeleted: { $ne: true } };
  if (query.status) filter.status = query.status;
  if (query.search) {
    const pattern = query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.title = { $regex: pattern, $options: "i" };
  }

  const sorts: Record<string, Sort> = {
    price_asc: { price: 1 },
    price_desc: { price: -1 },
  };
  const listings = await listingCollection
    .find(filter as Filter<Listing>)
    .sort(sorts[query.sort] ?? { createdAt: -1 })
    .toArray();

  const sellers = await userCollection
    .find({ _id: { $in: listings.map((listing) => listing.sellerId) } })
    .toArray();
  const names = new Map(
    sellers.map((s) => [String(s._id), s.businessName || s.name])
  );

  return (await withCategoryNames(listings)).map((listing) => ({
    ...listing,
    sellerName: names.get(String(listing.sellerId)) ?? "",
  }));
};

const moderateListing = async (id: string, status: unknown) => {
  if (status !== "approved" && status !== "rejected" && status !== "removed") {
    throw new HttpError(400, "Status must be approved, rejected or removed.");
  }
  const listing = await findListing(id);
  if (status !== "removed" && listing.status !== "pending") {
    throw new HttpError(409, "This listing is not waiting for review.");
  }

  const changes: Partial<Listing> =
    status === "removed"
      ? { isDeleted: true }
      : { status: status as ListingStatus };
  await listingCollection.updateOne(
    { _id: listing._id },
    { $set: { ...changes, updatedAt: new Date() } }
  );
};

const setFeatured = async (id: string, isFeatured: unknown) => {
  const listing = await findListing(id);
  if (listing.status !== "approved" && listing.status !== "active") {
    throw new HttpError(409, "Only approved listings can be featured.");
  }
  await listingCollection.updateOne(
    { _id: listing._id },
    { $set: { isFeatured: isFeatured === true, updatedAt: new Date() } }
  );
};

export default {
  createListing,
  loadSellerListings,
  updateListing,
  deleteListing,
  loadAllListings,
  moderateListing,
  setFeatured,
};
