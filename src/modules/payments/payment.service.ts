import { ObjectId } from "mongodb";
import type Stripe from "stripe";
import { callStripe, getStripe } from "../../infrastructure/payments/stripe.ts";
import { HttpError } from "../../platform/http.ts";
import {
  listingCollection,
  publicStatuses,
} from "../listings/listing.model.ts";
import { orderCollection, type Order } from "../orders/order.model.ts";
import { findOwnOrder, loadNames } from "../orders/order.service.ts";
import { userCollection } from "../users/user.model.ts";
import { paymentCollection, type Payment } from "./payment.model.ts";

const CURRENCY = "bdt";
// Stripe's shortest session life is 30 minutes.
const HOLD_MS = 31 * 60 * 1000;
// Stripe Checkout limits for taka amounts.
const MIN_AMOUNT = 100;
const MAX_AMOUNT = 999_999;

// Stripe counts in poisha.
const toMinor = (amount: number) => Math.round(amount * 100);

const clientUrl = () => process.env.CLIENT_URL || "http://localhost:3000";

const releaseListing = (order: Order) =>
  listingCollection.updateOne(
    { _id: order.listingId, reservedOrderId: order._id },
    { $unset: { reservedOrderId: "", reservedUntil: "" } }
  );

const refundIntent = (paymentIntentId: string) =>
  callStripe((stripe) =>
    stripe.refunds.create(
      { payment_intent: paymentIntentId },
      { idempotencyKey: `refund-${paymentIntentId}` }
    )
  );

const markExpired = async (sessionId: string) => {
  const payment = await paymentCollection.findOne({
    transactionId: sessionId,
    status: "pending",
  });
  if (!payment) return;
  await paymentCollection.updateOne(
    { _id: payment._id },
    { $set: { status: "failed", updatedAt: new Date() } }
  );
  const order = await orderCollection.findOne({ _id: payment.orderId });
  if (!order || order.status !== "pending") return;
  await orderCollection.updateOne(
    { _id: order._id, status: "pending" },
    { $set: { paymentStatus: "failed", updatedAt: new Date() } }
  );
  await releaseListing(order);
};

// Runs from the webhook and from the success page. Safe to run twice.
const fulfil = async (session: Stripe.Checkout.Session) => {
  if (session.payment_status !== "paid") return;

  const payment = await paymentCollection.findOne({
    transactionId: session.id,
  });
  if (!payment || payment.status === "paid" || payment.status === "refunded") {
    return;
  }
  const order = await orderCollection.findOne({ _id: payment.orderId });
  if (!order) return;

  if (
    session.currency !== CURRENCY ||
    session.amount_total !== toMinor(payment.amount)
  ) {
    throw new HttpError(409, "The paid amount does not match the order.");
  }

  const paymentIntentId = String(session.payment_intent);
  const markPayment = (status: Payment["status"]) =>
    paymentCollection.updateOne(
      { _id: payment._id },
      { $set: { status, paymentIntentId, updatedAt: new Date() } }
    );

  // A previous run got this far before stopping.
  if (order.transactionId === session.id) {
    await markPayment("paid");
    return;
  }

  // The listing is one item, so only one order can claim it.
  const canPay = order.status === "pending";
  const claim = canPay
    ? await listingCollection.updateOne(
        {
          _id: order.listingId,
          isDeleted: { $ne: true },
          $or: [
            { soldOrderId: { $exists: false } },
            { soldOrderId: order._id! },
          ],
        },
        {
          $set: {
            status: "sold",
            soldOrderId: order._id!,
            updatedAt: new Date(),
          },
          $unset: { reservedOrderId: "", reservedUntil: "" },
        }
      )
    : null;

  if (!claim?.matchedCount) {
    // Money arrived for something we cannot deliver, so give it back.
    await refundIntent(paymentIntentId);
    await markPayment("refunded");
    await orderCollection.updateOne(
      { _id: order._id, status: "pending" },
      {
        $set: {
          status: "cancelled",
          paymentStatus: "refunded",
          cancelledAt: new Date(),
          refundedAt: new Date(),
          updatedAt: new Date(),
        },
      }
    );
    return;
  }

  await orderCollection.updateOne(
    { _id: order._id, status: "pending" },
    {
      $set: {
        status: "confirmed",
        paymentStatus: "paid",
        amount: payment.amount,
        transactionId: session.id,
        paidAt: new Date(),
        updatedAt: new Date(),
      },
    }
  );
  await markPayment("paid");
};

// Settles earlier attempts. Returns a checkout page that is still open.
const settleAttempts = async (order: Order) => {
  const attempts = await paymentCollection
    .find({ orderId: order._id!, status: "pending" })
    .toArray();
  let open: Stripe.Checkout.Session | undefined;

  for (const attempt of attempts) {
    const session = await callStripe((stripe) =>
      stripe.checkout.sessions.retrieve(attempt.transactionId)
    );
    if (session.payment_status === "paid") {
      await fulfil(session);
      throw new HttpError(409, "This order has already been paid.");
    }
    if (session.status === "complete") {
      throw new HttpError(409, "Your payment is still being processed.");
    }
    if (session.status === "open") open = session;
    else await markExpired(session.id);
  }
  return open;
};

const assertPayable = (order: Order) => {
  if (order.status !== "pending" || order.paymentStatus === "paid") {
    throw new HttpError(409, "This order cannot be paid.");
  }
};

const startCheckout = async (orderId: string, buyerId: string) => {
  const order = await findOwnOrder(orderId, buyerId);
  assertPayable(order);
  const buyer = await userCollection.findOne({ _id: order.buyerId });
  if (!buyer || buyer.isBanned) {
    throw new HttpError(403, "This account cannot buy items.");
  }

  const open = await settleAttempts(order);
  if (open?.url) return { url: open.url };

  const listing = await listingCollection.findOne({
    _id: order.listingId,
    status: { $in: publicStatuses },
    isDeleted: { $ne: true },
  });
  if (!listing) throw new HttpError(409, "This item is no longer available.");
  if (listing.price < MIN_AMOUNT || listing.price > MAX_AMOUNT) {
    throw new HttpError(
      400,
      "Online payment works for prices from ৳100 to ৳9,99,999."
    );
  }

  // Hold the item so two people cannot pay for it at once.
  const now = new Date();
  const reservedUntil = new Date(now.getTime() + HOLD_MS);
  const hold = await listingCollection.updateOne(
    {
      _id: listing._id,
      status: { $in: publicStatuses },
      $or: [
        { reservedOrderId: { $exists: false } },
        { reservedOrderId: order._id! },
        { reservedUntil: { $lt: now } },
      ],
    },
    { $set: { reservedOrderId: order._id!, reservedUntil } }
  );
  if (!hold.matchedCount) {
    throw new HttpError(
      409,
      "Someone else is paying for this item. Try again in 30 minutes."
    );
  }

  const attempt = await paymentCollection.countDocuments({
    orderId: order._id!,
  });
  let session: Stripe.Checkout.Session;
  try {
    session = await callStripe((stripe) =>
      stripe.checkout.sessions.create(
        {
          mode: "payment",
          customer_email: buyer.email,
          client_reference_id: String(order._id),
          metadata: { orderId: String(order._id) },
          line_items: [
            {
              quantity: 1,
              // Built from the database, so no Stripe products are needed.
              price_data: {
                currency: CURRENCY,
                unit_amount: toMinor(listing.price),
                product_data: { name: listing.title },
              },
            },
          ],
          expires_at: Math.floor(reservedUntil.getTime() / 1000),
          success_url: `${clientUrl()}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${clientUrl()}/checkout/cancel?order=${order._id}`,
        },
        { idempotencyKey: `checkout-${order._id}-${attempt}` }
      )
    );
  } catch (err) {
    await releaseListing(order);
    throw err;
  }

  await orderCollection.updateOne(
    { _id: order._id },
    {
      $set: {
        amount: listing.price,
        paymentStatus: "unpaid",
        updatedAt: now,
      },
    }
  );
  await paymentCollection.insertOne({
    orderId: order._id!,
    transactionId: session.id,
    amount: listing.price,
    method: "stripe",
    status: "pending",
    createdAt: now,
    updatedAt: now,
  });
  return { url: session.url };
};

// The success page asks here. Stripe is asked, the browser is not trusted.
const verifySession = async (sessionId: string, buyerId: string) => {
  const payment = await paymentCollection.findOne({
    transactionId: sessionId,
  });
  if (!payment) throw new HttpError(404, "Payment not found.");
  await findOwnOrder(String(payment.orderId), buyerId);

  const session = await callStripe((stripe) =>
    stripe.checkout.sessions.retrieve(sessionId)
  );
  await fulfil(session);

  const order = await findOwnOrder(String(payment.orderId), buyerId);
  return {
    orderCode: order.orderCode,
    title: order.listingSnapshot.title,
    amount: order.amount,
    status: order.status,
    paymentStatus: order.paymentStatus,
  };
};

const cancelOrder = async (orderId: string, buyerId: string) => {
  const order = await findOwnOrder(orderId, buyerId);
  assertPayable(order);
  const open = await settleAttempts(order);
  if (open) {
    await callStripe((stripe) => stripe.checkout.sessions.expire(open.id));
    await markExpired(open.id);
  }
  await orderCollection.updateOne(
    { _id: order._id, status: "pending" },
    {
      $set: {
        status: "cancelled",
        cancelledAt: new Date(),
        updatedAt: new Date(),
      },
    }
  );
  await releaseListing(order);
};

const refundOrder = async (orderId: string) => {
  const order = ObjectId.isValid(orderId)
    ? await orderCollection.findOne({ _id: new ObjectId(orderId) })
    : null;
  const payment =
    order?.paymentStatus === "paid"
      ? await paymentCollection.findOne({
          orderId: order._id!,
          status: "paid",
        })
      : null;
  if (!order || !payment?.paymentIntentId) {
    throw new HttpError(409, "There is no payment to refund.");
  }

  await refundIntent(payment.paymentIntentId);
  const now = new Date();
  await paymentCollection.updateOne(
    { _id: payment._id },
    { $set: { status: "refunded", updatedAt: now } }
  );
  await orderCollection.updateOne(
    { _id: order._id },
    {
      $set: {
        status: "refunded",
        paymentStatus: "refunded",
        refundedAt: now,
        updatedAt: now,
      },
    }
  );

  // Not shipped yet, so the item can be sold again.
  if (order.status === "confirmed") {
    await listingCollection.updateOne(
      { _id: order.listingId, soldOrderId: order._id! },
      {
        $set: { status: "approved", updatedAt: now },
        $unset: { soldOrderId: "" },
      }
    );
  }
};

const handleWebhook = async (body: Buffer, signature: string) => {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new HttpError(503, "Webhook secret is not set.");

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(body, signature, secret);
  } catch {
    throw new HttpError(400, "Invalid webhook signature.");
  }

  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    await fulfil(event.data.object);
  }
  if (
    event.type === "checkout.session.expired" ||
    event.type === "checkout.session.async_payment_failed"
  ) {
    await markExpired(event.data.object.id);
  }
};

const loadTransactions = async () => {
  const payments = await paymentCollection
    .find({})
    .sort({ createdAt: -1 })
    .toArray();
  const orders = await orderCollection
    .find({ _id: { $in: payments.map((payment) => payment.orderId) } })
    .toArray();
  const byId = new Map(orders.map((order) => [String(order._id), order]));
  const users = await loadNames(
    orders.flatMap((order) => [order.buyerId, order.sellerId])
  );

  return payments.map((payment) => {
    const order = byId.get(String(payment.orderId));
    const seller = users.get(String(order?.sellerId));
    return {
      _id: payment._id,
      transactionId: payment.transactionId,
      orderCode: order?.orderCode ?? "",
      buyerName: users.get(String(order?.buyerId))?.name ?? "",
      sellerName: seller?.businessName || seller?.name || "",
      amount: payment.amount,
      method: "Stripe",
      status: payment.status,
      createdAt: payment.createdAt,
    };
  });
};

export default {
  startCheckout,
  verifySession,
  cancelOrder,
  refundOrder,
  handleWebhook,
  loadTransactions,
};
