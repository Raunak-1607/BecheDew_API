import type { NextFunction, Request, Response } from "express";
import { ObjectId } from "mongodb";
import { userCollection } from "../modules/users/user.model.ts";

// Use after requireAuth. Only approved, unbanned sellers pass.
export const requireApprovedSeller = async (
  _req: Request,
  res: Response,
  next: NextFunction
) => {
  const id = String(res.locals.userId);
  const user = ObjectId.isValid(id)
    ? await userCollection.findOne({ _id: new ObjectId(id) })
    : null;

  if (
    user?.role !== "seller" ||
    user.sellerStatus !== "approved" ||
    user.isBanned
  ) {
    res.status(403).send({
      success: false,
      message: "Only approved sellers can manage listings.",
    });
    return;
  }

  next();
};
