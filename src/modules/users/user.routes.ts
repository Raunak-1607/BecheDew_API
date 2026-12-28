import { Router } from "express";
import userController from "./user.controller.ts";
import wishlistController from "./wishlist.controller.ts";
import { requireAdmin } from "../../middlewares/require-admin.ts";
import { requireAuth } from "../../middlewares/require-auth.ts";
import { requireSelfOrAdmin } from "../../middlewares/require-role.ts";

const admin = [requireAuth, requireAdmin];
const selfOrAdmin = [requireAuth, requireSelfOrAdmin];

export const userRouter = Router();

userRouter.get("/me/wishlist", requireAuth, wishlistController.getWishlist);
userRouter.post(
  "/me/wishlist/:listingId",
  requireAuth,
  wishlistController.toggleWishlist
);

// Accounts are created by BetterAuth on register, so this one is for admins.
userRouter.post("/", admin, userController.createUser);
userRouter.get("/", admin, userController.getAllUsers);
userRouter.get("/email/:email", admin, userController.getUserByEmail);

userRouter.get("/:id", selfOrAdmin, userController.getUserById);
userRouter.patch("/:id", selfOrAdmin, userController.updateUser);
