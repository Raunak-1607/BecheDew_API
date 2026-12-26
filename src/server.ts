import "dotenv/config";
import app from "./app.ts";
import { connectToMongoDB } from "./config/db.ts";
import categoryService from "./modules/categories/category.service.ts";

const PORT = Number(process.env.PORT) || 5000;

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
  connectToMongoDB()
    .then((client) => client && categoryService.setupCategories())
    .catch((err) => console.error("Category setup failed:", err));
});
