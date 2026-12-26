import Stripe from "stripe";
import { HttpError } from "../../platform/http.ts";

let client: Stripe | undefined;

// Created on first use, so the API still starts without a key.
export const getStripe = () => {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new HttpError(503, "Payments are not set up. Add STRIPE_SECRET_KEY.");
  }
  client ??= new Stripe(key);
  return client;
};

// Turns Stripe failures into a message the buyer can read.
export const callStripe = async <T>(run: (stripe: Stripe) => Promise<T>) => {
  const stripe = getStripe();
  try {
    return await run(stripe);
  } catch (err) {
    console.error(err);
    throw new HttpError(
      502,
      "The payment service could not complete the request. Please try again."
    );
  }
};
