import { Router } from "express";
import reviewController from "./review.controller.ts";
import { requireAuth } from "../../middlewares/require-auth.ts";
import { requireAdmin } from "../../middlewares/require-admin.ts";

const admin = [requireAuth, requireAdmin];

export const reviewRouter = Router();

reviewRouter.post("/", requireAuth, reviewController.createReview);
reviewRouter.get("/me", requireAuth, reviewController.getMyReviews);

export const adminReviewRouter = Router();

adminReviewRouter.get("/", admin, reviewController.getAllReviews);
adminReviewRouter.delete("/:id", admin, reviewController.removeReview);
