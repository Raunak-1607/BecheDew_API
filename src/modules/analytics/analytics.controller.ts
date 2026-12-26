import { handle } from "../../platform/http.ts";
import analyticsService from "./analytics.service.ts";

export default {
  getUserOverview: handle((_req, res) =>
    analyticsService.loadUserOverview(String(res.locals.userId))
  ),
  getAdminOverview: handle(() => analyticsService.loadAdminOverview()),
  getSellerOverview: handle((_req, res) =>
    analyticsService.loadSellerOverview(String(res.locals.userId))
  ),
};
