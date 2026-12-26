import type { NextFunction, Request, Response } from "express";
import { ObjectId } from "mongodb";
import { userCollection } from "../modules/users/user.model.ts";

// Use after requireAuth. Reads the role from the database, not the token.
export const requireAdmin = async (
  _req: Request,
  res: Response,
  next: NextFunction
) => {
  const id = String(res.locals.userId);
  const user = ObjectId.isValid(id)
    ? await userCollection.findOne({ _id: new ObjectId(id) })
    : null;

  if (user?.role !== "admin" || user.isBanned) {
    res.status(403).send({ success: false, message: "Admins only." });
    return;
  }

  next();
};
