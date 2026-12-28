import "dotenv/config";
import app from "./app.ts";
import { connectToMongoDB } from "./config/db.ts";
import { setupPaymentIndexes } from "./modules/payments/payment.model.ts";
import { setupReviewIndexes } from "./modules/reviews/review.model.ts";
import { setupSellerApplications } from "./modules/sellerApplications/seller-application.model.ts";
import categoryService from "./modules/categories/category.service.ts";

const PORT = Number(process.env.PORT) || 5000;

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
  connectToMongoDB()
    .then(async (client) => {
      if (!client) return;
      await setupPaymentIndexes();
      await setupReviewIndexes();
      await setupSellerApplications();
      await categoryService.setupCategories();
    })
    .catch((err) => console.error("Database setup failed:", err));
});
