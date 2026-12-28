import type { NextFunction, Request, Response } from "express";
import { ObjectId } from "mongodb";
import { userCollection, type UserRole } from "../modules/users/user.model.ts";

const forbid = (res: Response, message: string) => {
  res.status(403).send({ success: false, message });
};

// The role comes from the database, never from the token or the request.
const findActiveUser = async (res: Response) => {
  const id = String(res.locals.userId);
  const user = ObjectId.isValid(id)
    ? await userCollection.findOne({ _id: new ObjectId(id) })
    : null;
  return user && !user.isBanned ? user : null;
};

// Use after requireAuth. Allows only the given roles.
export const requireRole =
  (...allowed: UserRole[]) =>
  async (_req: Request, res: Response, next: NextFunction) => {
    const user = await findActiveUser(res);
    if (!user || !allowed.includes(user.role)) {
      forbid(res, "You do not have permission to do this.");
      return;
    }
    next();
  };

// Use after requireAuth on /:id routes. Allows the account owner or an admin.
export const requireSelfOrAdmin = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const user = await findActiveUser(res);
  if (!user || (user.role !== "admin" && String(user._id) !== req.params.id)) {
    forbid(res, "You can only use your own account.");
    return;
  }
  next();
};
