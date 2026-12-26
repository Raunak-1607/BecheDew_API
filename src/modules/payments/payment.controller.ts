import { handle } from "../../platform/http.ts";
import paymentService from "./payment.service.ts";

export default {
  initiate: handle((req, res) =>
    paymentService.startCheckout(
      String(req.body?.orderId ?? ""),
      String(res.locals.userId)
    )
  ),
  verify: handle((req, res) =>
    paymentService.verifySession(
      String(req.body?.sessionId ?? ""),
      String(res.locals.userId)
    )
  ),
  webhook: handle((req) =>
    paymentService.handleWebhook(
      req.body as Buffer,
      String(req.headers["stripe-signature"] ?? "")
    )
  ),
  getTransactions: handle(() => paymentService.loadTransactions()),
};
