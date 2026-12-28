import { handle } from "../../platform/http.ts";
import paymentService from "../payments/payment.service.ts";
import orderService from "./order.service.ts";

const userId = (value: unknown) => String(value);

export default {
  createOrder: handle(
    (req, res) =>
      orderService.createOrder(userId(res.locals.userId), req.body ?? {}),
    201
  ),
  getMyOrders: handle((_req, res) =>
    orderService.loadMyOrders(userId(res.locals.userId))
  ),
  getMySales: handle((_req, res) =>
    orderService.loadMySales(userId(res.locals.userId))
  ),
  getOrder: handle((req, res) =>
    orderService.loadOrderDetails(
      String(req.params.id),
      userId(res.locals.userId)
    )
  ),
  shipOrder: handle((req, res) =>
    orderService.shipOrder(String(req.params.id), userId(res.locals.userId))
  ),
  deliverOrder: handle((req, res) =>
    orderService.deliverOrder(String(req.params.id), userId(res.locals.userId))
  ),
  cancelOrder: handle((req, res) =>
    paymentService.cancelOrder(String(req.params.id), userId(res.locals.userId))
  ),
  getAllOrders: handle((req) =>
    orderService.loadAdminOrders({
      search: String(req.query.search ?? "").trim(),
      status: String(req.query.status ?? ""),
      paymentStatus: String(req.query.paymentStatus ?? ""),
      date: String(req.query.date ?? ""),
    })
  ),
  refundOrder: handle((req) =>
    paymentService.refundOrder(String(req.params.id))
  ),
};
