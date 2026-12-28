import { Router } from "express";
import applicationController from "./seller-application.controller.ts";
import { requireAuth } from "../../middlewares/require-auth.ts";

export const sellerApplicationRouter = Router();

sellerApplicationRouter.get(
  "/me",
  requireAuth,
  applicationController.getMyApplication
);
sellerApplicationRouter.post(
  "/",
  requireAuth,
  applicationController.submitApplication
);
