import { requireRole } from "./require-role.ts";

// Use after requireAuth.
export const requireAdmin = requireRole("admin");
