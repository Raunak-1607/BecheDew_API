import { Router } from "express";
import { chatRouter } from "../modules/ai/chat.routes.ts";
import { sellerApplicationRouter } from "../modules/sellerApplications/seller-application.routes.ts";
import { analyticsRouter } from "../modules/analytics/analytics.routes.ts";
import { categoryRouter } from "../modules/categories/category.routes.ts";
import {
  adminListingRouter,
  listingRouter,
} from "../modules/listings/listing.routes.ts";
import { userRouter } from "../modules/users/user.routes.ts";
import {
  adminOrderRouter,
  orderRouter,
} from "../modules/orders/order.routes.ts";
import {
  adminTransactionRouter,
  paymentRouter,
} from "../modules/payments/payment.routes.ts";
import {
  adminReviewRouter,
  reviewRouter,
} from "../modules/reviews/review.routes.ts";
import { adminUserRouter } from "../modules/users/admin-user.routes.ts";

const router = Router();

router.use("/users", userRouter);
router.use("/seller-applications", sellerApplicationRouter);
router.use("/chats", chatRouter);
router.use("/analytics", analyticsRouter);
router.use("/admin/listings", adminListingRouter);
router.use("/admin/orders", adminOrderRouter);
router.use("/admin/transactions", adminTransactionRouter);
router.use("/admin/reviews", adminReviewRouter);
router.use("/admin", adminUserRouter);
router.use("/orders", orderRouter);
router.use("/reviews", reviewRouter);
router.use("/payments", paymentRouter);
router.use("/categories", categoryRouter);
router.use("/listings", listingRouter);

export default router;
