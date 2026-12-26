import { Router } from "express";
import categoryController from "./category.controller.ts";
import { requireAuth } from "../../middlewares/require-auth.ts";
import { requireAdmin } from "../../middlewares/require-admin.ts";

export const categoryRouter = Router();

const admin = [requireAuth, requireAdmin];

categoryRouter.get("/", categoryController.getCategories);
categoryRouter.post("/", admin, categoryController.createCategory);
categoryRouter.patch("/:id", admin, categoryController.updateCategory);
categoryRouter.delete("/:id", admin, categoryController.deleteCategory);
