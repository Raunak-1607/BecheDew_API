import { Router } from "express";
import analyticsController from "./analytics.controller.ts";
import { requireAdmin } from "../../middlewares/require-admin.ts";
import { requireAuth } from "../../middlewares/require-auth.ts";
import { requireApprovedSeller } from "../../middlewares/require-seller.ts";

export const analyticsRouter = Router();

analyticsRouter.get(
  "/seller",
  [requireAuth, requireApprovedSeller],
  analyticsController.getSellerOverview
);
analyticsRouter.get("/user", requireAuth, analyticsController.getUserOverview);
analyticsRouter.get(
  "/admin",
  [requireAuth, requireAdmin],
  analyticsController.getAdminOverview
);
