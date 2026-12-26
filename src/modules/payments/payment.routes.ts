import { Router } from "express";
import paymentController from "./payment.controller.ts";
import { requireAuth } from "../../middlewares/require-auth.ts";
import { requireAdmin } from "../../middlewares/require-admin.ts";

export const paymentRouter = Router();

paymentRouter.post("/initiate", requireAuth, paymentController.initiate);
paymentRouter.post("/verify", requireAuth, paymentController.verify);

export const adminTransactionRouter = Router();

adminTransactionRouter.get(
  "/",
  [requireAuth, requireAdmin],
  paymentController.getTransactions
);
