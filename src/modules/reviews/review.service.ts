import { ObjectId, type Filter } from "mongodb";
import { HttpError } from "../../platform/http.ts";
import { orderCollection } from "../orders/order.model.ts";
import { findOwnOrder, loadNames } from "../orders/order.service.ts";
import { userCollection } from "../users/user.model.ts";
import { reviewCollection, type Review } from "./review.model.ts";

type Payload = Record<string, unknown>;

const createReview = async (reviewerId: string, payload: Payload) => {
  const rating = Number(payload.rating);
  const comment =
    typeof payload.comment === "string" ? payload.comment.trim() : "";

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new HttpError(400, "Rating must be from 1 to 5.");
  }
  if (comment.length < 5 || comment.length > 1000) {
    throw new HttpError(400, "Comment must be 5 to 1000 characters.");
  }

  // Only the buyer of the order can review it.
  const order = await findOwnOrder(String(payload.orderId ?? ""), reviewerId);
  if (order.status !== "delivered") {
    throw new HttpError(409, "You can review an order once it is delivered.");
  }
  const reviewer = await userCollection.findOne({ _id: order.buyerId });
  if (!reviewer || reviewer.isBanned) {
    throw new HttpError(403, "This account cannot write reviews.");
  }

  const duplicate = new HttpError(409, "You have already reviewed this order.");
  if (await reviewCollection.findOne({ orderId: order._id! })) throw duplicate;

  const review: Review = {
    orderId: order._id!,
    reviewerId: order.buyerId,
    sellerId: order.sellerId,
    listingId: order.listingId,
    rating,
    comment,
    createdAt: new Date(),
  };
  try {
    const result = await reviewCollection.insertOne(review);
    return { ...review, _id: result.insertedId };
  } catch (err) {
    // Two requests at once: the unique index stops the second.
    if ((err as { code?: number }).code === 11000) throw duplicate;
    throw err;
  }
};

const loadReviews = async (filter: Filter<Review>) => {
  const reviews = await reviewCollection
    .find({ ...filter, isRemoved: { $ne: true } })
    .sort({ createdAt: -1 })
    .toArray();
  const orders = await orderCollection
    .find({ _id: { $in: reviews.map((review) => review.orderId) } })
    .toArray();
  const byId = new Map(orders.map((order) => [String(order._id), order]));
  const users = await loadNames(
    reviews.flatMap((review) => [review.reviewerId, review.sellerId])
  );

  return reviews.map((review) => {
    const order = byId.get(String(review.orderId));
    const seller = users.get(String(review.sellerId));
    return {
      _id: review._id,
      orderCode: order?.orderCode ?? "",
      title: order?.listingSnapshot.title ?? "",
      buyerName: users.get(String(review.reviewerId))?.name ?? "",
      sellerName: seller?.businessName || seller?.name || "",
      rating: review.rating,
      comment: review.comment,
      createdAt: review.createdAt,
    };
  });
};

// Reviews already written, and delivered orders still waiting for one.
const loadMyReviews = async (userId: string) => {
  const id = new ObjectId(userId);
  const [reviews, delivered, written] = await Promise.all([
    loadReviews({ reviewerId: id }),
    orderCollection
      .find({ buyerId: id, status: "delivered" })
      .sort({ createdAt: -1 })
      .toArray(),
    reviewCollection.find({ reviewerId: id }).toArray(),
  ]);
  const done = new Set(written.map((review) => String(review.orderId)));

  return {
    reviews,
    pending: delivered
      .filter((order) => !done.has(String(order._id)))
      .map((order) => ({
        orderId: order._id,
        orderCode: order.orderCode,
        title: order.listingSnapshot.title,
      })),
  };
};

const loadAllReviews = () => loadReviews({});

const removeReview = async (id: string) => {
  const result = ObjectId.isValid(id)
    ? await reviewCollection.updateOne(
        { _id: new ObjectId(id), isRemoved: { $ne: true } },
        { $set: { isRemoved: true } }
      )
    : null;
  if (!result?.matchedCount) throw new HttpError(404, "Review not found.");
};

export default {
  createReview,
  loadMyReviews,
  loadAllReviews,
  removeReview,
};
