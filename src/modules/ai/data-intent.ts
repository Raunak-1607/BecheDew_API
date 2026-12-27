import { normalize } from "./normalize.ts";

// Data questions the chat can answer from the database. The intent decides
// which scoped query runs; the language model never queries MongoDB itself.
export type ListingFilters = {
  keywords: string[];
  category: string;
  minPrice: string;
  maxPrice: string;
  condition: string;
  location: string;
  sort: string;
};

export type ChatDataIntent =
  | { type: "listing-search"; filters: ListingFilters }
  | { type: "latest-order" }
  | { type: "none" };

const has = (text: string, words: string[]) =>
  words.some((word) => text.includes(` ${word} `));

const ORDER_PHRASES = [
  "my order",
  "my orders",
  "my latest order",
  "my last order",
  "my recent order",
  "latest order",
  "last order",
  "order status",
  "my payment",
  "did i pay",
];

// Policy questions about orders are answered from the FAQ instead.
const ORDER_POLICY_WORDS = ["cancel", "refund", "return"];

const SEARCH_PHRASES = [
  "i need",
  "need a",
  "need an",
  "i want",
  "looking for",
  "show me",
  "show",
  "find",
  "buy a",
  "buy an",
  "to buy",
  "suggest",
  "recommend",
  "do you have",
  "is there",
  "available",
  "lagbe",
  "chai",
  "dekhao",
  "khujchi",
];

const FOLLOW_UP_WORDS = ["cheaper", "ones", "one", "other", "others", "more"];

// Words that point to a category, by category slug.
const CATEGORY_WORDS: Record<string, string[]> = {
  electronics: [
    "electronics",
    "phone",
    "iphone",
    "samsung",
    "mobile",
    "smartphone",
    "laptop",
    "macbook",
    "computer",
    "pc",
    "monitor",
    "tablet",
    "ipad",
    "camera",
    "headphone",
    "earbud",
    "speaker",
    "tv",
    "television",
  ],
  furniture: [
    "furniture",
    "table",
    "desk",
    "chair",
    "sofa",
    "bed",
    "wardrobe",
    "shelf",
  ],
  vehicles: [
    "vehicle",
    "car",
    "bike",
    "motorcycle",
    "motorbike",
    "scooter",
    "bicycle",
    "cycle",
    "yamaha",
    "honda",
  ],
  books: ["book", "textbook", "novel"],
  fashion: ["fashion", "watch", "shoe", "shirt", "dress", "bag", "jacket"],
  "home-appliances": [
    "appliance",
    "fridge",
    "refrigerator",
    "oven",
    "microwave",
    "ac",
    "fan",
    "washing",
    "blender",
  ],
};

const LOCATIONS: Record<string, string> = {
  dhaka: "Dhaka",
  chattogram: "Chattogram",
  chittagong: "Chattogram",
  sylhet: "Sylhet",
  rajshahi: "Rajshahi",
  khulna: "Khulna",
  barishal: "Barishal",
  barisal: "Barishal",
  rangpur: "Rangpur",
  mymensingh: "Mymensingh",
  cumilla: "Cumilla",
  comilla: "Cumilla",
  gazipur: "Gazipur",
  narayanganj: "Narayanganj",
  mirpur: "Mirpur",
  dhanmondi: "Dhanmondi",
  gulshan: "Gulshan",
  banani: "Banani",
  uttara: "Uttara",
  mohammadpur: "Mohammadpur",
  bashundhara: "Bashundhara",
};

// Words that say nothing about the product itself.
const STOP_WORDS = new Set(
  `a about above affordable all an and any anything are at available bangladesh bdt below best better between budget buy
  can cheap cheaper cheapest chai condition could dekhao do does er expensive find for from get give good have hello hey hi
  i im in is it items ki khujchi lagbe less like listing listings looking low lowest maximum max me min minimum moddhe
  more my near need nice of ok on one ones or other others over please price priced product products recommend second
  hand show some something suggest than thanks that the there these this to tk taka takar under up used want what which
  with within would you your much how many old pre owned amar ekta`.split(/\s+/)
);

const AMOUNT = "(\\d+(?:\\.\\d+)?) ?(k|thousand|hajar|lakh|lac)?";
const CURRENCY = "(?:bdt |tk |taka |takar )?";
const RANGE = new RegExp(
  ` (?:between|from) ${CURRENCY}${AMOUNT} ${CURRENCY}(?:and|to) ${CURRENCY}${AMOUNT}(?= )`
);
const MAX = [
  new RegExp(
    ` (?:under|below|less than|within|up to|upto|max|maximum|budget|budget is|budget of) ${CURRENCY}${AMOUNT}(?= )`
  ),
  new RegExp(` ${AMOUNT} ${CURRENCY}(?:er )?(?:moddhe|budget|or less)(?= )`),
];
const MIN = new RegExp(
  ` (?:over|above|more than|at least|min|minimum) ${CURRENCY}${AMOUNT}(?= )`
);

const toAmount = (value = "", unit = "") => {
  const scale = /^la/.test(unit) ? 100_000 : unit ? 1000 : 1;
  return String(Number(value) * scale);
};

const singular = (word: string) =>
  /(ch|sh|x)es$/.test(word)
    ? word.slice(0, -2)
    : word.length > 3 && /[^s]s$/.test(word)
      ? word.slice(0, -1)
      : word;

const readFilters = (message: string): ListingFilters => {
  let text = normalize(message);
  // Finds a pattern and removes it, so "30000" is not used as a keyword.
  const take = (pattern: RegExp) => {
    const found = text.match(pattern);
    if (found) text = text.replace(pattern, "");
    return found;
  };

  const range = take(RANGE);
  const max = range ?? take(MAX[0]!) ?? take(MAX[1]!);
  const min = range ?? take(MIN);

  const condition = take(/ like new(?= )/)
    ? "like-new"
    : take(/ (?:refurbished|refurb)(?= )/)
      ? "refurbished"
      : take(/ (?:brand )?new(?= )/)
        ? "new"
        : "";

  const sort = has(text, ["cheap", "cheaper", "cheapest", "lowest"])
    ? "price_asc"
    : has(text, ["expensive"])
      ? "price_desc"
      : "newest";

  const words = text.trim().split(" ").map(singular);
  const place = words.find((word) => Object.hasOwn(LOCATIONS, word));
  const category =
    Object.entries(CATEGORY_WORDS).find(([, known]) =>
      words.some((word) => known.includes(word))
    )?.[0] ?? "";

  return {
    keywords: words
      .filter(
        (word) =>
          word.length > 1 &&
          !STOP_WORDS.has(word) &&
          !Object.hasOwn(LOCATIONS, word) &&
          // A category name on its own is not in the listing titles.
          word !== CATEGORY_WORDS[category]?.[0]
      )
      .slice(0, 5),
    category,
    minPrice: min ? toAmount(min[1], min[2]) : "",
    maxPrice: range
      ? toAmount(range[3], range[4])
      : max
        ? toAmount(max[1], max[2])
        : "",
    condition,
    location: place ? LOCATIONS[place]! : "",
    sort,
  };
};

export const detectDataIntent = (
  message: string,
  earlierMessages: string[],
  isPolicyQuestion: boolean
): ChatDataIntent => {
  const text = normalize(message);
  if (has(text, ORDER_PHRASES) && !has(text, ORDER_POLICY_WORDS)) {
    return { type: "latest-order" };
  }

  const filters = readFilters(message);
  const hasBudget = Boolean(filters.minPrice || filters.maxPrice);
  const asksToSee = has(text, SEARCH_PHRASES);

  // "any cheaper ones?" keeps the product from the earlier message.
  if (
    !filters.keywords.length &&
    !filters.category &&
    !isPolicyQuestion &&
    (hasBudget || filters.location || has(text, FOLLOW_UP_WORDS))
  ) {
    const previous = earlierMessages
      .toReversed()
      .map(readFilters)
      .find((item) => item.category || item.maxPrice);
    if (previous) {
      return {
        type: "listing-search",
        filters: {
          keywords: previous.keywords,
          category: previous.category,
          minPrice: filters.minPrice || previous.minPrice,
          maxPrice: filters.maxPrice || previous.maxPrice,
          condition: filters.condition || previous.condition,
          location: filters.location || previous.location,
          sort: filters.sort === "newest" ? previous.sort : filters.sort,
        },
      };
    }
  }

  // "How do I sell my phone?" names a product but is not a search.
  const isHowTo = /^ (how (?!much|many)|why|what does|can i sell)/.test(text);
  const isSearch =
    hasBudget ||
    (!isHowTo &&
      !has(text, ["sell", "selling"]) &&
      (filters.category
        ? asksToSee || !isPolicyQuestion
        : asksToSee && !isPolicyQuestion && filters.keywords.length > 0));

  return isSearch ? { type: "listing-search", filters } : { type: "none" };
};
