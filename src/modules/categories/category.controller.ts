import { handle } from "../../platform/http.ts";
import categoryService from "./category.service.ts";

const getCategories = handle((req) =>
  categoryService.loadCategories(req.query.includeInactive === "true")
);

const createCategory = handle(
  (req) => categoryService.createCategory(req.body ?? {}),
  201
);

const updateCategory = handle((req) =>
  categoryService.updateCategory(String(req.params.id), req.body ?? {})
);

const deleteCategory = handle((req) =>
  categoryService.deleteCategory(String(req.params.id))
);

export default {
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
};
