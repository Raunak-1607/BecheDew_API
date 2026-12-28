import { Router } from "express";
import orderController from "./order.controller.ts";
import { requireAuth } from "../../middlewares/require-auth.ts";
import { requireAdmin } from "../../middlewares/require-admin.ts";
import { requireRole } from "../../middlewares/require-role.ts";
import { requireApprovedSeller } from "../../middlewares/require-seller.ts";

const seller = [requireAuth, requireApprovedSeller];
const buyerOrSeller = [requireAuth, requireRole("user", "seller")];
const admin = [requireAuth, requireAdmin];

export const orderRouter = Router();

orderRouter.post("/", requireAuth, orderController.createOrder);
orderRouter.get("/my-orders", requireAuth, orderController.getMyOrders);
orderRouter.get("/my-sales", seller, orderController.getMySales);
// Keep "/:id" after "/my-orders" and "/my-sales".
orderRouter.get("/:id", requireAuth, orderController.getOrder);
orderRouter.patch("/:id/ship", seller, orderController.shipOrder);
orderRouter.patch("/:id/deliver", buyerOrSeller, orderController.deliverOrder);
orderRouter.patch("/:id/cancel", requireAuth, orderController.cancelOrder);

export const adminOrderRouter = Router();

adminOrderRouter.get("/", admin, orderController.getAllOrders);
adminOrderRouter.patch("/:id/refund", admin, orderController.refundOrder);
