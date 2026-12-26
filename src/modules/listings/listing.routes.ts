import { Router } from "express";
import listingController from "./listing.controller.ts";
import { requireAuth } from "../../middlewares/require-auth.ts";
import { requireAdmin } from "../../middlewares/require-admin.ts";
import { requireApprovedSeller } from "../../middlewares/require-seller.ts";

const seller = [requireAuth, requireApprovedSeller];
const admin = [requireAuth, requireAdmin];

export const listingRouter = Router();

listingRouter.get("/", listingController.getPublicListings);
listingRouter.get("/seller/me", seller, listingController.getMyListings);
// Keep "/:id" after "/seller/me".
listingRouter.get("/:id", listingController.getPublicListing);
listingRouter.post("/", seller, listingController.createListing);
listingRouter.patch("/:id", seller, listingController.updateListing);
listingRouter.delete("/:id", seller, listingController.deleteListing);

export const adminListingRouter = Router();

adminListingRouter.get("/", admin, listingController.getAllListings);
adminListingRouter.patch(
  "/:id/status",
  admin,
  listingController.moderateListing
);
adminListingRouter.patch("/:id/featured", admin, listingController.setFeatured);
