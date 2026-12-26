import cors from "cors";
import express, { type Express, type Request, type Response } from "express";
import router from "./routes/index.ts";
import paymentController from "./modules/payments/payment.controller.ts";

const app: Express = express();

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    credentials: true,
  })
);
// Stripe signs the raw bytes, so this must come before express.json().
app.post(
  "/api/v1/payments/stripe/webhook",
  express.raw({ type: "application/json" }),
  paymentController.webhook
);
app.use(express.json());

app.use("/api/v1", router);

app.get("/", (_req: Request, res: Response) => {
  res.send("Hello Bechedaw API!");
});

export default app;
