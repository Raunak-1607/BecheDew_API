import { normalize } from "./normalize.ts";

// The only source of truth the assistant has for how Bechedaw.com works.
// Update an answer here when the feature behind it changes.
export type FaqEntry = {
  question: string;
  answer: string;
  // Lowercase words or phrases used to match a user message.
  keywords: string[];
};

export const FAQ_ENTRIES: FaqEntry[] = [
  {
    question: "How do I buy a product?",
    answer:
      "Log in, open a listing, click Buy Now, enter your shipping address and phone number, then pay with Stripe. The order then appears in My Orders in your dashboard.",
    keywords: ["buy", "buying", "purchase", "buy now", "checkout"],
  },
  {
    question: "How can I pay, and in which currency?",
    answer:
      "Payments are made online by card through Stripe, in Bangladeshi Taka (BDT). Bechedaw.com never sees or stores your card details. Cash on delivery is not available.",
    keywords: [
      "pay",
      "payment",
      "payments",
      "payment method",
      "card",
      "stripe",
      "bkash",
      "nagad",
      "cash on delivery",
      "cod",
      "currency",
    ],
  },
  {
    question: "Can I cancel an order or get a refund?",
    answer:
      "You can cancel an unpaid order from My Orders. A paid order can only be refunded by an admin, so contact support from the Contact page.",
    keywords: [
      "cancel",
      "cancellation",
      "refund",
      "refunds",
      "return",
      "money back",
    ],
  },
  {
    question: "How does delivery work and how do I track my order?",
    answer:
      "The seller ships the product to your address and updates the order to shipped, then delivered. You can follow the status in My Orders.",
    keywords: [
      "delivery",
      "deliver",
      "shipping",
      "shipped",
      "track",
      "tracking",
    ],
  },
  {
    question: "How do I sell on Bechedaw.com?",
    answer:
      "Register and choose I want to Sell, then submit your business details and an NID or document photo. If you already have a buyer account, apply from Become a Seller in your dashboard. An admin reviews the application. After approval you can create listings from the seller dashboard.",
    keywords: [
      "sell",
      "selling",
      "seller",
      "become a seller",
      "verification",
      "nid",
      "application",
    ],
  },
  {
    question: "Why is my listing not visible?",
    answer:
      "Every new listing is pending until an admin approves it. Only approved listings appear in the marketplace.",
    keywords: [
      "listing not visible",
      "my listing",
      "listing pending",
      "approve",
      "approval",
    ],
  },
  {
    question: "How do reviews work?",
    answer:
      "A buyer can leave one rating from 1 to 5 with a comment for each delivered order. Reviews appear on the seller's listings. Admins can remove abusive reviews.",
    keywords: ["review", "reviews", "rating", "ratings"],
  },
  {
    question: "What do the listing conditions mean?",
    answer:
      "New: never used. Like-New: barely used with no visible wear. Used: works, with normal signs of use. Refurbished: repaired or restored to working order.",
    keywords: [
      "condition",
      "conditions",
      "refurbished mean",
      "like new mean",
      "what is refurbished",
      "what is like new",
    ],
  },
  {
    question: "Are prices negotiable, and is a price fair?",
    answer:
      "The price on the listing is the price you pay at checkout. To judge a price, compare similar listings by condition and age.",
    keywords: ["negotiable", "negotiate", "bargain", "discount", "fair price"],
  },
];

// The best matching entries for a message, or an empty list.
export const findMatchingFaqs = (message: string, limit = 2) => {
  const text = normalize(message);
  return FAQ_ENTRIES.map((entry) => ({
    entry,
    score: entry.keywords.filter((word) => text.includes(` ${word} `)).length,
  }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ entry }) => entry);
};
