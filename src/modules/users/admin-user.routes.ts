import { Router } from "express";
import adminUserController from "./admin-user.controller.ts";
import { requireAuth } from "../../middlewares/require-auth.ts";
import { requireAdmin } from "../../middlewares/require-admin.ts";

export const adminUserRouter = Router();

const admin = [requireAuth, requireAdmin];

adminUserRouter.get("/users", admin, adminUserController.getUsers);
adminUserRouter.patch("/users/:id/ban", admin, adminUserController.banUser);
adminUserRouter.patch(
  "/users/:id/promote",
  admin,
  adminUserController.promoteUser
);
adminUserRouter.get("/sellers", admin, adminUserController.getSellers);
adminUserRouter.patch(
  "/sellers/:id/review",
  admin,
  adminUserController.reviewSeller
);
adminUserRouter.patch(
  "/sellers/:id/suspend",
  admin,
  adminUserController.suspendSeller
);
