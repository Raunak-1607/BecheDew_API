import { Router } from "express";
import chatController from "./chat.controller.ts";
import { requireAuth } from "../../middlewares/require-auth.ts";

export const chatRouter = Router();

// Signed-in only, so strangers cannot use up the Gemini quota.
chatRouter.post("/general", requireAuth, chatController.postGeneral);
