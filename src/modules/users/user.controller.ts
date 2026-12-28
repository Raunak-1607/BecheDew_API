import type { Request, Response } from "express";
import { handle, HttpError } from "../../platform/http.ts";
import userService from "./user.service.ts";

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

const updateUser = handle(async (req) => {
  const user = await userService.updateUser(
    String(req.params.id),
    req.body ?? {}
  );
  if (!user) throw new HttpError(404, "User not found.");
  return user;
});

export default {
  getAllUsers,
  getUserByEmail,
  getUserById,
  createUser,
  updateUser,
};
