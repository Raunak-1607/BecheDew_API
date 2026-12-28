import type { Request, Response } from "express";
import adminUserService, { AdminError } from "./admin-user.service.ts";

const handle =
  (run: (req: Request, res: Response) => Promise<unknown>) =>
  async (req: Request, res: Response) => {
    try {
      const data = await run(req, res);
      res.status(200).send({ success: true, data: data ?? null });
    } catch (err) {
      if (err instanceof AdminError) {
        res.status(err.status).send({ success: false, message: err.message });
        return;
      }
      console.error(err);
      res
        .status(500)
        .send({ success: false, message: "Something went wrong." });
    }
  };

const getUsers = handle((req) =>
  adminUserService.loadUsers(String(req.query.search ?? "").trim())
);

const getSellers = handle((req) =>
  adminUserService.loadSellers(String(req.query.status ?? ""))
);

const banUser = handle(async (req) => {
  // Without an explicit false, this bans.
  await adminUserService.setBanned(
    String(req.params.id),
    req.body?.isBanned !== false
  );
});

const promoteUser = handle(async (req, res) => {
  await adminUserService.promoteToSeller(
    String(req.params.id),
    res.locals.userId
  );
});

const reviewSeller = handle(async (req, res) => {
  await adminUserService.reviewSeller(
    String(req.params.id),
    req.body?.decision,
    res.locals.userId
  );
});

const suspendSeller = handle(async (req) => {
  await adminUserService.suspendSeller(String(req.params.id));
});

export default {
  getUsers,
  getSellers,
  banUser,
  promoteUser,
  reviewSeller,
  suspendSeller,
};
