import { Router } from "express";
import { categoryRouter } from "../modules/categories/category.routes.ts";
import {
  adminListingRouter,
  listingRouter,
} from "../modules/listings/listing.routes.ts";
import { userRouter } from "../modules/users/user.routes.ts";
import { adminUserRouter } from "../modules/users/admin-user.routes.ts";

const router = Router();

router.use("/users", userRouter);
router.use("/admin/listings", adminListingRouter);
router.use("/admin", adminUserRouter);
router.use("/categories", categoryRouter);
router.use("/listings", listingRouter);

export default router;
