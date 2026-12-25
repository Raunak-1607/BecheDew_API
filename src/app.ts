import cors from "cors";
import express, { type Express, type Request, type Response } from "express";
import router from "./routes/index.ts";

const app: Express = express();

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    credentials: true,
  })
);
app.use(express.json());

app.use("/api/v1", router);

app.get("/", (_req: Request, res: Response) => {
  res.send("Hello Bechedaw API!");
});

export default app;
