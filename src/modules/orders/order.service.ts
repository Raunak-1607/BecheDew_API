import { randomBytes } from "node:crypto";
import { ObjectId, type Filter } from "mongodb";
import { HttpError } from "../../platform/http.ts";
import {
  listingCollection,
  publicStatuses,
} from "../listings/listing.model.ts";
import { paymentCollection } from "../payments/payment.model.ts";
import { reviewCollection } from "../reviews/review.model.ts";
import { userCollection } from "../users/user.model.ts";
import { orderCollection, type Order } from "./order.model.ts";

type Payload = Record<string, unknown>;

const text = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";

const findBuyer = async (id: string) => {
  const user = ObjectId.isValid(id)
    ? await userCollection.findOne({ _id: new ObjectId(id) })
    : null;
  if (!user || user.isBanned || user.role === "admin") {
    throw new HttpError(403, "This account cannot buy items.");
  }
  return user;
};

// Another person's order looks the same as a missing one.
export const findOwnOrder = async (id: string, buyerId: string) => {
  const order = ObjectId.isValid(id)
    ? await orderCollection.findOne({ _id: new ObjectId(id) })
    : null;
  if (!order || String(order.buyerId) !== buyerId) {
    throw new HttpError(404, "Order not found.");
  }
  return order;
};

// The amount always comes from the listing, never from the request.
const createOrder = async (buyerId: string, payload: Payload) => {
  const buyer = await findBuyer(buyerId);
  const listingId = text(payload.listingId);
  const shippingAddress = text(payload.shippingAddress);
  const phone = text(payload.phone);

  if (shippingAddress.length < 10 || shippingAddress.length > 300) {
    throw new HttpError(400, "Address must be 10 to 300 characters.");
  }
  if (!/^\+?[0-9 -]{7,20}$/.test(phone)) {
    throw new HttpError(400, "Enter a valid phone number.");
  }

  const listing = ObjectId.isValid(listingId)
    ? await listingCollection.findOne({
        _id: new ObjectId(listingId),
        status: { $in: publicStatuses },
        isDeleted: { $ne: true },
      })
    : null;
  if (!listing) throw new HttpError(404, "This item is no longer available.");
  if (String(listing.sellerId) === buyerId) {
    throw new HttpError(403, "You cannot buy your own listing.");
  }

  const details = {
    amount: listing.price,
    shippingAddress,
    phone,
    listingSnapshot: { title: listing.title, image: listing.images[0] ?? "" },
    updatedAt: new Date(),
  };

  // Reuse an unpaid order instead of piling up copies.
  const existing = await orderCollection.findOne({
    buyerId: buyer._id,
    listingId: listing._id,
    status: "pending",
  });
  if (existing) {
    await orderCollection.updateOne({ _id: existing._id }, { $set: details });
    return { ...existing, ...details };
  }

  const order: Order = {
    ...details,
    orderCode: `BD-${randomBytes(4).toString("hex").toUpperCase()}`,
    buyerId: buyer._id,
    sellerId: listing.sellerId,
    listingId: listing._id,
    status: "pending",
    paymentStatus: "unpaid",
    createdAt: new Date(),
  };
  const result = await orderCollection.insertOne(order);
  return { ...order, _id: result.insertedId };
};

export const loadNames = async (ids: ObjectId[]) => {
  const users = await userCollection.find({ _id: { $in: ids } }).toArray();
  return new Map(users.map((user) => [String(user._id), user]));
};

const loadOrders = async (filter: Filter<Order>) => {
  const orders = await orderCollection
    .find(filter)
    .sort({ createdAt: -1 })
    .toArray();
  const users = await loadNames(
    orders.flatMap((order) => [order.buyerId, order.sellerId])
  );

  return orders.map((order) => {
    const seller = users.get(String(order.sellerId));
    return {
      ...order,
      buyerName: users.get(String(order.buyerId))?.name ?? "",
      sellerName: seller?.businessName || seller?.name || "",
    };
  });
};

const loadMyOrders = async (buyerId: string) => {
  const id = new ObjectId(buyerId);
  const [orders, reviews] = await Promise.all([
    loadOrders({ buyerId: id }),
    reviewCollection.find({ reviewerId: id }).toArray(),
  ]);
  const reviewed = new Set(reviews.map((review) => String(review.orderId)));
  return orders.map((order) => ({
    ...order,
    isReviewed: reviewed.has(String(order._id)),
  }));
};

const wasPaid = (order: Order) =>
  order.paymentStatus === "paid" || order.paymentStatus === "refunded";

// For the buyer, the seller and admins. Everyone else gets "not found".
const loadOrderDetails = async (id: string, userId: string) => {
  const order = ObjectId.isValid(id)
    ? await orderCollection.findOne({ _id: new ObjectId(id) })
    : null;
  if (!order) throw new HttpError(404, "Order not found.");

  const users = await loadNames([
    order.buyerId,
    order.sellerId,
    new ObjectId(userId),
  ]);
  const viewer = users.get(userId);
  const canView =
    String(order.buyerId) === userId ||
    (String(order.sellerId) === userId && wasPaid(order)) ||
    viewer?.role === "admin";
  if (!viewer || viewer.isBanned || !canView) {
    throw new HttpError(404, "Order not found.");
  }

  const [payment, review] = await Promise.all([
    paymentCollection.findOne({
      orderId: order._id,
      status: { $in: ["paid", "refunded"] },
    }),
    reviewCollection.findOne({ orderId: order._id }),
  ]);
  const seller = users.get(String(order.sellerId));

  return {
    ...order,
    // Orders from before the timeline have no paidAt of their own.
    paidAt: order.paidAt ?? payment?.createdAt,
    isReviewed: Boolean(review),
    buyerName: users.get(String(order.buyerId))?.name ?? "",
    seller: {
      name: seller?.businessName || seller?.name || "",
      isVerified: seller?.sellerStatus === "approved",
      // Contact details are shared only after payment.
      email: wasPaid(order) ? (seller?.email ?? "") : "",
      phone: wasPaid(order) ? (seller?.phone ?? "") : "",
    },
  };
};

// Sellers only see orders that were actually paid.
const loadMySales = (sellerId: string) =>
  loadOrders({
    sellerId: new ObjectId(sellerId),
    paymentStatus: { $in: ["paid", "refunded"] },
  });

const loadAdminOrders = async (query: {
  search: string;
  status: string;
  paymentStatus: string;
  date: string;
}) => {
  const filter: Filter<Order> = {};
  if (query.status) filter.status = query.status as Order["status"];
  if (query.paymentStatus) {
    filter.paymentStatus = query.paymentStatus as Order["paymentStatus"];
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(query.date)) {
    // A Bangladesh calendar day.
    const start = new Date(`${query.date}T00:00:00+06:00`);
    if (!Number.isNaN(start.getTime())) {
      filter.createdAt = {
        $gte: start,
        $lt: new Date(start.getTime() + 86_400_000),
      };
    }
  }

  const orders = await loadOrders(filter);
  const search = query.search.toLowerCase();
  if (!search) return orders;
  return orders.filter((order) =>
    [order.orderCode, order.buyerName, order.sellerName].some((value) =>
      value.toLowerCase().includes(search)
    )
  );
};

const shipOrder = async (id: string, sellerId: string) => {
  const result = ObjectId.isValid(id)
    ? await orderCollection.updateOne(
        {
          _id: new ObjectId(id),
          sellerId: new ObjectId(sellerId),
          status: "confirmed",
          paymentStatus: "paid",
        },
        {
          $set: {
            status: "shipped",
            shippedAt: new Date(),
            updatedAt: new Date(),
          },
        }
      )
    : null;
  if (!result?.matchedCount) {
    throw new HttpError(409, "This order cannot be marked as shipped.");
  }
};

// The buyer confirms the item arrived, or the seller does. Only after shipping.
const deliverOrder = async (id: string, userId: string) => {
  const person = new ObjectId(userId);
  const result = ObjectId.isValid(id)
    ? await orderCollection.updateOne(
        {
          _id: new ObjectId(id),
          $or: [{ buyerId: person }, { sellerId: person }],
          status: "shipped",
        },
        {
          $set: {
            status: "delivered",
            deliveredAt: new Date(),
            updatedAt: new Date(),
          },
        }
      )
    : null;
  if (!result?.matchedCount) {
    throw new HttpError(409, "This order cannot be marked as delivered.");
  }
};

export default {
  createOrder,
  loadMyOrders,
  loadOrderDetails,
  loadMySales,
  loadAdminOrders,
  shipOrder,
  deliverOrder,
};
