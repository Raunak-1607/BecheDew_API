import { ObjectId, type Document, type Filter, type Sort } from "mongodb";
import { db } from "../../config/db.ts";
import { HttpError } from "../../platform/http.ts";
import { categoryCollection } from "../categories/category.model.ts";
import { userCollection } from "../users/user.model.ts";
import {
  listingCollection,
  type Listing,
  type ListingCondition,
  publicStatuses,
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

export type PublicListingQuery = {
  search: string;
  category: string;
  minPrice: string;
  maxPrice: string;
  condition: string;
  location: string;
  sort: string;
  page: string;
  limit: string;
};

const escapeRegex = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Old and new spellings of the same place.
const spellings: Record<string, string[]> = {
  Chattogram: ["Chattogram", "Chittagong"],
  Barishal: ["Barishal", "Barisal"],
  Cumilla: ["Cumilla", "Comilla"],
};

const publicSorts: Record<string, Sort> = {
  newest: { isFeatured: -1, createdAt: -1, _id: -1 },
  price_asc: { price: 1, _id: 1 },
  price_desc: { price: -1, _id: -1 },
  popular: { views: -1, _id: -1 },
};

const buildPublicFilter = async (query: PublicListingQuery) => {
  const filter: Filter<Document> = {
    status: { $in: publicStatuses },
    isDeleted: { $ne: true },
  };

  if (query.search) {
    const match = { $regex: escapeRegex(query.search), $options: "i" };
    filter.$or = [{ title: match }, { description: match }];
  }

  // Comma separated category slugs.
  const slugs = query.category.split(",").filter(Boolean);
  if (slugs.length) {
    const chosen = await categoryCollection
      .find({ slug: { $in: slugs } })
      .toArray();
    filter.categoryId = { $in: chosen.map((category) => category._id) };
  }

  const price: Record<string, number> = {};
  const min = Number(query.minPrice);
  const max = Number(query.maxPrice);
  if (query.minPrice && Number.isFinite(min)) price.$gte = min;
  if (query.maxPrice && Number.isFinite(max)) price.$lte = max;
  if (Object.keys(price).length) filter.price = price;

  if (conditions.includes(query.condition as ListingCondition)) {
    filter.condition = query.condition;
  }

  if (query.location) {
    const names = spellings[query.location] ?? [query.location];
    filter.location = {
      $regex: names.map(escapeRegex).join("|"),
      $options: "i",
    };
  }

  return filter as Filter<Listing>;
};

// What anyone can see. Seller ids and moderation fields are left out.
const loadPublicListings = async (query: PublicListingQuery) => {
  const filter = await buildPublicFilter(query);
  const limit = Math.min(Math.max(Math.floor(Number(query.limit)) || 6, 1), 24);
  const total = await listingCollection.countDocuments(filter);
  const totalPages = Math.max(Math.ceil(total / limit), 1);
  const page = Math.min(
    Math.max(Math.floor(Number(query.page)) || 1, 1),
    totalPages
  );

  const listings = await listingCollection
    .find(filter)
    .sort(publicSorts[Object.hasOwn(publicSorts, query.sort) ? query.sort : "newest"]!)
    .skip((page - 1) * limit)
    .limit(limit)
    .toArray();

  const items = (await withCategoryNames(listings)).map((listing) => ({
    _id: listing._id,
    title: listing.title,
    description: listing.description,
    images: listing.images,
    price: listing.price,
    condition: listing.condition,
    location: listing.location,
    isFeatured: listing.isFeatured,
    categoryName: listing.categoryName,
    createdAt: listing.createdAt,
  }));

  return { items, total, page, limit, totalPages };
};

const toShortName = (name: string) => {
  const [first = "Buyer", ...rest] = name.trim().split(/\s+/);
  return rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first;
};

// Public details page. Also counts the view.
const loadPublicListing = async (id: string) => {
  const listing = ObjectId.isValid(id)
    ? await listingCollection.findOneAndUpdate(
        {
          _id: new ObjectId(id),
          status: { $in: publicStatuses },
          isDeleted: { $ne: true },
        },
        { $inc: { views: 1 } },
        { returnDocument: "after" }
      )
    : null;
  if (!listing) throw new HttpError(404, "Listing not found.");

  const [seller, category, reviews, completedSales] = await Promise.all([
    userCollection.findOne({ _id: listing.sellerId }),
    categoryCollection.findOne({ _id: listing.categoryId }),
    db
      .collection("reviews")
      .find({ sellerId: listing.sellerId, isRemoved: { $ne: true } })
      .sort({ createdAt: -1 })
      .toArray(),
    db
      .collection("orders")
      .countDocuments({ sellerId: listing.sellerId, status: "delivered" }),
  ]);

  const latest = reviews.slice(0, 5);
  const buyers = latest.length
    ? await userCollection
        .find({ _id: { $in: latest.map((review) => review.reviewerId) } })
        .toArray()
    : [];
  const buyerNames = new Map(buyers.map((b) => [String(b._id), b.name]));
  const ratingTotal = reviews.reduce((sum, r) => sum + Number(r.rating), 0);

  // Only public facts about the seller and reviewers are returned.
  return {
    _id: listing._id,
    title: listing.title,
    description: listing.description,
    images: listing.images,
    price: listing.price,
    condition: listing.condition,
    location: listing.location,
    isFeatured: listing.isFeatured,
    views: listing.views,
    categoryName: category?.name ?? "",
    createdAt: listing.createdAt,
    seller: {
      name: seller?.businessName || seller?.name || "Seller",
      isVerified: seller?.sellerStatus === "approved",
      memberSince: seller?.createdAt?.getFullYear() ?? null,
      rating: reviews.length ? ratingTotal / reviews.length : null,
      reviewCount: reviews.length,
      completedSales,
    },
    reviews: latest.map((review) => ({
      _id: review._id,
      rating: Number(review.rating),
      comment: String(review.comment ?? ""),
      buyerName: toShortName(buyerNames.get(String(review.reviewerId)) ?? ""),
    })),
  };
};

export default {
  loadPublicListing,
  loadPublicListings,
  createListing,
  loadSellerListings,
  updateListing,
  deleteListing,
  loadAllListings,
  moderateListing,
  setFeatured,
};
