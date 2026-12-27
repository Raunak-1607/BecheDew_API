import { ObjectId } from "mongodb";
import { HttpError } from "../../platform/http.ts";
import {
  listingCollection,
  publicStatuses,
  type Listing,
} from "../listings/listing.model.ts";
import { userCollection } from "./user.model.ts";

const findUser = async (userId: string) => {
  const user = await userCollection.findOne({ _id: new ObjectId(userId) });
  if (!user || user.isBanned) {
    throw new HttpError(403, "This account cannot use the wishlist.");
  }
  return user;
};

const isAvailable = (listing: Listing) =>
  !listing.isDeleted && publicStatuses.includes(listing.status);

const loadWishlist = async (userId: string) => {
  const { wishlist = [] } = await findUser(userId);
  const listings = await listingCollection
    .find({ _id: { $in: wishlist } })
    .toArray();
  const byId = new Map(listings.map((item) => [String(item._id), item]));

  // Last saved first. Sold and removed items stay, so buyers see what happened.
  return wishlist
    .toReversed()
    .map((id) => byId.get(String(id)))
    .filter((item) => item !== undefined)
    .map((item) => ({
      _id: item._id,
      title: item.title,
      image: item.images[0] ?? "",
      price: item.price,
      priceDrop: Math.max((item.previousPrice ?? 0) - item.price, 0),
      location: item.location,
      availability: isAvailable(item)
        ? "available"
        : item.status === "sold"
          ? "sold"
          : "unavailable",
    }));
};

// Saves the listing, or removes it when it is already saved.
const toggleWishlist = async (userId: string, listingId: string) => {
  if (!ObjectId.isValid(listingId)) {
    throw new HttpError(404, "Listing not found.");
  }
  const id = new ObjectId(listingId);
  const user = await findUser(userId);

  if (user.wishlist?.some((item) => String(item) === String(id))) {
    await userCollection.updateOne(
      { _id: user._id },
      { $pull: { wishlist: id }, $set: { updatedAt: new Date() } }
    );
    return { isSaved: false };
  }

  const listing = await listingCollection.findOne({ _id: id });
  if (!listing || !isAvailable(listing)) {
    throw new HttpError(404, "This listing is no longer available.");
  }
  if (String(listing.sellerId) === userId) {
    throw new HttpError(403, "You cannot save your own listing.");
  }
  await userCollection.updateOne(
    { _id: user._id },
    { $addToSet: { wishlist: id }, $set: { updatedAt: new Date() } }
  );
  return { isSaved: true };
};

export default { loadWishlist, toggleWishlist };
