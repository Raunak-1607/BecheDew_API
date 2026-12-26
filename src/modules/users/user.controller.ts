import type { Request, Response } from "express";
import userService, { SellerApplicationError } from "./user.service.ts";

const getAllUsers = async (_req: Request, res: Response) => {
  try {
    const users = await userService.loadAllUsers();
    res.status(200).send({ success: true, data: users });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load users.";
    res.status(500).send({ success: false, message });
  }
};

const getUserByEmail = async (req: Request, res: Response) => {
  try {
    const email = String(req.params.email);
    const user = await userService.loadUserByEmail(email);
    if (!user) {
      res.status(404).send({ success: false, message: "User not found." });
      return;
    }
    res.status(200).send({ success: true, data: user });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load user.";
    res.status(500).send({ success: false, message });
  }
};

const getUserById = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const user = await userService.loadUserById(id);
    if (!user) {
      res.status(404).send({ success: false, message: "User not found." });
      return;
    }
    res.status(200).send({ success: true, data: user });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load user.";
    res.status(500).send({ success: false, message });
  }
};

const createUser = async (req: Request, res: Response) => {
  try {
    const user = await userService.createUser(req.body ?? {});
    res.status(201).send({ success: true, data: user });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create user.";
    const status = message.includes("already exists") ? 409 : 400;
    res.status(status).send({ success: false, message });
  }
};

const updateUser = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const updated = await userService.updateUser(id, req.body ?? {});
    if (!updated) {
      res.status(404).send({ success: false, message: "User not found." });
      return;
    }
    res.status(200).send({ success: true, data: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update user.";
    res.status(400).send({ success: false, message });
  }
};

const sendApplicationError = (res: Response, err: unknown) => {
  if (err instanceof SellerApplicationError) {
    res.status(err.status).send({ success: false, message: err.message });
    return;
  }
  console.error(err);
  res.status(500).send({ success: false, message: "Something went wrong." });
};

const getMySellerApplication = async (_req: Request, res: Response) => {
  try {
    const application = await userService.loadSellerApplication(
      res.locals.userId
    );
    res.status(200).send({ success: true, data: application });
  } catch (err) {
    sendApplicationError(res, err);
  }
};

const submitMySellerApplication = async (req: Request, res: Response) => {
  try {
    const application = await userService.submitSellerApplication(
      res.locals.userId,
      req.body ?? {}
    );
    res.status(200).send({ success: true, data: application });
  } catch (err) {
    sendApplicationError(res, err);
  }
};

export default {
  getMySellerApplication,
  submitMySellerApplication,
  getAllUsers,
  getUserByEmail,
  getUserById,
  createUser,
  updateUser,
};
