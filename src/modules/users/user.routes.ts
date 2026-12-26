import { Router } from "express";
import userController from "./user.controller.ts";

export const userRouter = Router();

userRouter.get("/", userController.getAllUsers);
userRouter.get("/email/:email", userController.getUserByEmail);
userRouter.get("/:id", userController.getUserById);
userRouter.post("/", userController.createUser);
userRouter.patch("/:id", userController.updateUser);
