import { ObjectId, type Document } from "mongodb";
import { db } from "../../config/db.ts";
import { categoryCollection } from "../categories/category.model.ts";
import { listingCollection } from "../listings/listing.model.ts";
import { orderCollection } from "../orders/order.model.ts";
import { userCollection } from "../users/user.model.ts";

const countListings = async (sellerId: ObjectId) => {
  const groups = await listingCollection
    .aggregate<{ _id: string; total: number }>([
      { $match: { sellerId, isDeleted: { $ne: true } } },
      { $group: { _id: "$status", total: { $sum: 1 } } },
    ])
    .toArray();
  const totals = new Map(groups.map((group) => [group._id, group.total]));
  const count = (status: string) => totals.get(status) ?? 0;

  return {
    activeListings: count("approved") + count("active"),
    pendingListings: count("pending"),
    soldListings: count("sold"),
  };
};

const summarizeOrders = async (sellerId: ObjectId) => {
  // Add up a value only for orders that match the condition.
  const sumWhen = (condition: Document, value: unknown = 1) => ({
    $sum: { $cond: [condition, value, 0] },
  });
  const isPaid = { $eq: ["$paymentStatus", "paid"] };

  const [result] = await orderCollection
    .aggregate<{ totals: Document[]; recent: Document[] }>([
      // Orders that were never paid are not sales.
      { $match: { sellerId, paymentStatus: { $in: ["paid", "refunded"] } } },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                ordersReceived: { $sum: 1 },
                salesRevenue: sumWhen(isPaid, "$amount"),
                pendingShipments: sumWhen({
                  $and: [isPaid, { $eq: ["$status", "confirmed"] }],
                }),
              },
            },
          ],
          recent: [
            { $sort: { createdAt: -1 } },
            { $limit: 5 },
            {
              $lookup: {
                from: userCollection.collectionName,
                localField: "buyerId",
                foreignField: "_id",
                as: "buyer",
              },
            },
            {
              $project: {
                orderCode: 1,
                listingSnapshot: 1,
                amount: 1,
                status: 1,
                paymentStatus: 1,
                createdAt: 1,
                buyerName: { $arrayElemAt: ["$buyer.name", 0] },
              },
            },
          ],
        },
      },
    ])
    .toArray();

  const totals = result?.totals[0];
  return {
    ordersReceived: Number(totals?.ordersReceived ?? 0),
    salesRevenue: Number(totals?.salesRevenue ?? 0),
    pendingShipments: Number(totals?.pendingShipments ?? 0),
    recentOrders: result?.recent ?? [],
  };
};

const loadSellerOverview = async (sellerId: string) => {
  const id = new ObjectId(sellerId);
  const [listings, orders] = await Promise.all([
    countListings(id),
    summarizeOrders(id),
  ]);
  return { ...listings, ...orders };
};

const loadUserOverview = async (userId: string) => {
  const id = new ObjectId(userId);
  const [[result], user, recentReviews] = await Promise.all([
    orderCollection
      .aggregate<{ totals: Document[]; recent: Document[] }>([
        { $match: { buyerId: id, status: { $ne: "cancelled" } } },
        {
          $facet: {
            totals: [
              {
                $group: {
                  _id: null,
                  totalOrders: { $sum: 1 },
                  totalSpent: {
                    $sum: {
                      $cond: [
                        { $eq: ["$paymentStatus", "paid"] },
                        "$amount",
                        0,
                      ],
                    },
                  },
                },
              },
            ],
            recent: [
              { $sort: { createdAt: -1 } },
              { $limit: 5 },
              {
                $project: {
                  orderCode: 1,
                  listingSnapshot: 1,
                  amount: 1,
                  status: 1,
                  paymentStatus: 1,
                  createdAt: 1,
                },
              },
            ],
          },
        },
      ])
      .toArray(),
    userCollection.findOne({ _id: id }),
    db
      .collection("reviews")
      .find({ reviewerId: id, isRemoved: { $ne: true } })
      .sort({ createdAt: -1 })
      .limit(3)
      .toArray(),
  ]);

  const totals = result?.totals[0];
  return {
    totalOrders: Number(totals?.totalOrders ?? 0),
    totalSpent: Number(totals?.totalSpent ?? 0),
    wishlistCount:
      (user as { wishlist?: unknown[] } | null)?.wishlist?.length ?? 0,
    recentOrders: result?.recent ?? [],
    recentReviews: recentReviews.map((review) => ({
      _id: review._id,
      rating: Number(review.rating),
      comment: String(review.comment ?? ""),
    })),
  };
};

// Months are counted in Bangladesh time.
const TIME_ZONE = "+06:00";

const monthKey = {
  $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: TIME_ZONE },
};

const lastMonths = (count: number) => {
  const now = new Date(Date.now() + 6 * 60 * 60 * 1000);
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - index, 1)
    );
    return {
      key: date.toISOString().slice(0, 7),
      label: date.toLocaleDateString("en-GB", {
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }),
    };
  });
};

const loadAdminOverview = async () => {
  const live = { $match: { isDeleted: { $ne: true } } };
  const paid = { $match: { paymentStatus: "paid" } };

  const [statuses, newListings, sales, totalOrders, categories] =
    await Promise.all([
      listingCollection
        .aggregate<{ _id: string; total: number }>([
          live,
          { $group: { _id: "$status", total: { $sum: 1 } } },
        ])
        .toArray(),
      listingCollection
        .aggregate<{ _id: string; total: number }>([
          { $group: { _id: monthKey, total: { $sum: 1 } } },
        ])
        .toArray(),
      orderCollection
        .aggregate<{ _id: string; total: number; revenue: number }>([
          paid,
          {
            $group: {
              _id: monthKey,
              total: { $sum: 1 },
              revenue: { $sum: "$amount" },
            },
          },
        ])
        .toArray(),
      orderCollection.countDocuments({}),
      listingCollection
        .aggregate<{ name?: string; listings: number }>([
          live,
          { $group: { _id: "$categoryId", listings: { $sum: 1 } } },
          { $sort: { listings: -1 } },
          { $limit: 5 },
          {
            $lookup: {
              from: categoryCollection.collectionName,
              localField: "_id",
              foreignField: "_id",
              as: "category",
            },
          },
          {
            $project: {
              listings: 1,
              name: { $arrayElemAt: ["$category.name", 0] },
            },
          },
        ])
        .toArray(),
    ]);

  const counts = new Map(statuses.map((item) => [item._id, item.total]));
  const count = (status: string) => counts.get(status) ?? 0;
  const totalListings = statuses.reduce((sum, item) => sum + item.total, 0);
  const added = new Map(newListings.map((item) => [item._id, item.total]));
  const sold = new Map(sales.map((item) => [item._id, item]));

  return {
    totalListings,
    activeListings: count("approved") + count("active"),
    pendingListings: count("pending"),
    soldListings: count("sold"),
    totalOrders,
    paidOrders: sales.reduce((sum, item) => sum + item.total, 0),
    totalRevenue: sales.reduce((sum, item) => sum + item.revenue, 0),
    monthly: lastMonths(6).map(({ key, label }) => ({
      month: label,
      newListings: added.get(key) ?? 0,
      paidOrders: sold.get(key)?.total ?? 0,
      revenue: sold.get(key)?.revenue ?? 0,
    })),
    popularCategories: categories.map((item) => ({
      name: item.name ?? "Uncategorised",
      listings: item.listings,
      share: Math.round((item.listings / totalListings) * 100),
    })),
  };
};

export default { loadSellerOverview, loadUserOverview, loadAdminOverview };
