import { ObjectId } from "mongodb";
import { HttpError } from "../../platform/http.ts";
import {
  listingCollection,
  publicStatuses,
} from "../listings/listing.model.ts";
import { categoryCollection, type Category } from "./category.model.ts";

const defaultCategories = [
  ["Electronics", "Phones, laptops, cameras and audio"],
  ["Furniture", "Desks, chairs and home furniture"],
  ["Vehicles", "Cars, motorbikes and bicycles"],
  ["Books", "Textbooks, novels and study material"],
  ["Fashion", "Clothing, shoes, bags and watches"],
  ["Home Appliances", "Kitchen and household appliances"],
] as const;

const toSlug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

// Runs on server start. Adds the default categories to an empty database.
const setupCategories = async () => {
  await categoryCollection.createIndex({ name: 1 }, { unique: true });
  await categoryCollection.createIndex({ slug: 1 }, { unique: true });

  if ((await categoryCollection.countDocuments()) > 0) return;

  const start = Date.now();
  await categoryCollection.insertMany(
    defaultCategories.map(([name, description], index) => ({
      name,
      slug: toSlug(name),
      description,
      image: "",
      isActive: true,
      // Keeps the order shown on the homepage.
      createdAt: new Date(start + index),
    }))
  );
};

const loadCategories = async (includeInactive: boolean) => {
  const categories = await categoryCollection
    .find(includeInactive ? {} : { isActive: true })
    .sort({ createdAt: 1 })
    .toArray();

  const counts = await listingCollection
    .aggregate<{ _id: ObjectId; total: number }>([
      {
        $match: {
          status: { $in: publicStatuses },
          isDeleted: { $ne: true },
        },
      },
      { $group: { _id: "$categoryId", total: { $sum: 1 } } },
    ])
    .toArray();
  const totals = new Map(counts.map((row) => [String(row._id), row.total]));

  return categories.map((category) => ({
    ...category,
    listingCount: totals.get(String(category._id)) ?? 0,
  }));
};

const readPayload = (payload: Record<string, unknown>) => {
  const text = (value: unknown) =>
    typeof value === "string" ? value.trim() : "";
  const name = text(payload.name);
  const description = text(payload.description);
  const image = text(payload.image);
  const slug = toSlug(name);

  if (name.length < 2 || name.length > 50 || !slug) {
    throw new HttpError(400, "Name must be 2 to 50 characters.");
  }
  if (!description || description.length > 300) {
    throw new HttpError(400, "Description is required, up to 300 characters.");
  }
  if (image && !/^https?:\/\/\S+$/i.test(image)) {
    throw new HttpError(400, "Enter a valid image URL.");
  }

  return {
    name,
    slug,
    description,
    image,
    isActive: payload.isActive !== false,
  };
};

const assertUnique = async (slug: string, ownId?: ObjectId) => {
  const existing = await categoryCollection.findOne({ slug });
  if (existing && String(existing._id) !== String(ownId)) {
    throw new HttpError(409, "A category with this name already exists.");
  }
};

const findCategory = async (id: string): Promise<Category> => {
  const category = ObjectId.isValid(id)
    ? await categoryCollection.findOne({ _id: new ObjectId(id) })
    : null;
  if (!category) throw new HttpError(404, "Category not found.");
  return category;
};

const createCategory = async (payload: Record<string, unknown>) => {
  const values = readPayload(payload);
  await assertUnique(values.slug);
  const category = { ...values, createdAt: new Date() };
  const result = await categoryCollection.insertOne(category);
  return { ...category, _id: result.insertedId };
};

const updateCategory = async (
  id: string,
  payload: Record<string, unknown>
) => {
  const category = await findCategory(id);
  const values = readPayload(payload);
  await assertUnique(values.slug, category._id);
  await categoryCollection.updateOne(
    { _id: category._id! },
    { $set: values }
  );
  return { ...category, ...values };
};

const deleteCategory = async (id: string) => {
  const category = await findCategory(id);
  const inUse = await listingCollection.countDocuments({
    categoryId: category._id!,
    isDeleted: { $ne: true },
  });
  if (inUse > 0) {
    throw new HttpError(409, "This category still has listings.");
  }
  await categoryCollection.deleteOne({ _id: category._id! });
};

export default {
  setupCategories,
  loadCategories,
  createCategory,
  updateCategory,
  deleteCategory,
};
