import { Router } from "express";
import userController from "./user.controller.ts";
import wishlistController from "./wishlist.controller.ts";
import { requireAuth } from "../../middlewares/require-auth.ts";

export const userRouter = Router();

userRouter.get(
  "/me/seller-application",
  requireAuth,
  userController.getMySellerApplication
);
userRouter.patch(
  "/me/seller-application",
  requireAuth,
  userController.submitMySellerApplication
);
userRouter.get("/me/wishlist", requireAuth, wishlistController.getWishlist);
userRouter.post(
  "/me/wishlist/:listingId",
  requireAuth,
  wishlistController.toggleWishlist
);
userRouter.get("/", userController.getAllUsers);
userRouter.get("/email/:email", userController.getUserByEmail);
userRouter.get("/:id", userController.getUserById);
userRouter.post("/", userController.createUser);
userRouter.patch("/:id", userController.updateUser);
