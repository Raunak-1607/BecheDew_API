import { Router } from "express";
import orderController from "./order.controller.ts";
import { requireAuth } from "../../middlewares/require-auth.ts";
import { requireAdmin } from "../../middlewares/require-admin.ts";
import { requireApprovedSeller } from "../../middlewares/require-seller.ts";

const seller = [requireAuth, requireApprovedSeller];
const admin = [requireAuth, requireAdmin];

export const orderRouter = Router();

orderRouter.post("/", requireAuth, orderController.createOrder);
orderRouter.get("/my-orders", requireAuth, orderController.getMyOrders);
orderRouter.get("/my-sales", seller, orderController.getMySales);
orderRouter.patch("/:id/ship", seller, orderController.shipOrder);
orderRouter.patch("/:id/deliver", seller, orderController.deliverOrder);
orderRouter.patch("/:id/cancel", requireAuth, orderController.cancelOrder);

export const adminOrderRouter = Router();

adminOrderRouter.get("/", admin, orderController.getAllOrders);
adminOrderRouter.patch("/:id/refund", admin, orderController.refundOrder);
