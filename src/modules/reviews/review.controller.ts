import { handle } from "../../platform/http.ts";
import reviewService from "./review.service.ts";

export default {
  createReview: handle(
    (req, res) =>
      reviewService.createReview(String(res.locals.userId), req.body ?? {}),
    201
  ),
  getMyReviews: handle((_req, res) =>
    reviewService.loadMyReviews(String(res.locals.userId))
  ),
  getAllReviews: handle(() => reviewService.loadAllReviews()),
  removeReview: handle((req) =>
    reviewService.removeReview(String(req.params.id))
  ),
};
