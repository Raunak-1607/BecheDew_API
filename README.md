# Bechedaw.com API

**The backend of Bechedaw.com, a Community Buy & Sell Marketplace for Pre-Owned Goods**

This is a modular Express and MongoDB API. It handles listings, orders, payments, reviews, seller approval, analytics and the AI shopping assistant.

## Links

| | |
| :--- | :--- |
| Live API | https://beche-dew-api.vercel.app |
| Live site | https://beche-dew.vercel.app |
| Server repository | https://github.com/Raunak-1607/BecheDew_API |
| Client repository | https://github.com/Raunak-1607/BecheDew |

Try it in the browser: https://beche-dew-api.vercel.app/api/v1/listings

## Purpose

The API keeps the marketplace rules on the server, where they cannot be changed from the browser. It checks who is asking, what they may do, and what an item really costs before anything is saved.

## Test Credentials

Log in on the live site with these accounts.

| Role | Email | Password |
| :--- | :--- | :--- |
| Admin | `ADD_ADMIN_EMAIL` | `ADD_ADMIN_PASSWORD` |
| Seller (approved) | `ADD_SELLER_EMAIL` | `ADD_SELLER_PASSWORD` |
| User (buyer) | `ADD_BUYER_EMAIL` | `ADD_BUYER_PASSWORD` |

## Key Features

- **JWT authentication:** verifies BetterAuth tokens by signature, expiry, issuer and audience
- **Role-based access:** middleware for users, approved sellers and admins, with the role read from the database
- **Seller approval:** applications are stored in their own collection with the reviewer and date
- **Listing moderation:** new listings stay pending until an admin approves them
- **Search on the server:** filters, sorting and pagination use MongoDB queries
- **Stripe payments:** the price always comes from the database, and every payment is verified on the server
- **Payment safety:** one successful payment for each order, signed webhooks and refunds
- **Reviews:** only for delivered orders, and only once for each order
- **Analytics:** dashboard statistics from MongoDB aggregation pipelines
- **AI assistant:** Google Gemini answers with real listings only

## npm Packages Used

| Package | Used for |
| :--- | :--- |
| `express` | Web server |
| `mongodb` | Database driver |
| `jose` | JWT verification |
| `stripe` | Payments, refunds and webhooks |
| `@google/genai` | Google Gemini AI |
| `cors` | Allows requests from the website |
| `dotenv` | Reads the `.env` file |
| `typescript`, `tsx` | Development tools |
| `@types/express`, `@types/cors`, `@types/node` | TypeScript types |

## Run on Your Computer

You need Node.js 20 or newer and a MongoDB database.

```bash
git clone https://github.com/Raunak-1607/BecheDew_API.git
cd BecheDew_API
npm install
npm run dev
```

Create a `.env` file before you start the server:

```env
PORT=5000
MONGODB_URI=your_mongodb_connection_string
DB_NAME=bechedew
CLIENT_URL=http://localhost:3000
STRIPE_SECRET_KEY=your_stripe_secret_key
STRIPE_WEBHOOK_SECRET=your_stripe_webhook_secret
GEMINI_API_KEY=your_gemini_key
GEMINI_AI_MODEL=
```

- `CLIENT_URL` must match the website address exactly, without a `/` at the end.
- `STRIPE_WEBHOOK_SECRET` is needed on the deployed API.
- `GEMINI_AI_MODEL` is optional.

## Scripts

| Command | What it does |
| :--- | :--- |
| `npm run dev` | Starts the server and restarts on changes |
| `npm run build` | Compiles TypeScript into `dist` |
| `npm run start` | Runs the compiled server |
| `npm run typecheck` | Checks the types |

## API Endpoints

Every address starts with `/api/v1`. Protected routes need this header:

```text
Authorization: Bearer <token>
```

### Public

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| GET | `/listings` | Search, filter, sort and page through listings |
| GET | `/listings/:id` | Listing details |
| GET | `/categories` | All active categories |

### Logged-in users

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| GET | `/users/:id` | Own account (admins can see any) |
| PATCH | `/users/:id` | Update own account (admins can update any) |
| GET | `/users/me/wishlist` | Own wishlist |
| POST | `/users/me/wishlist/:listingId` | Add or remove a wishlist item |
| POST | `/seller-applications` | Apply to become a seller |
| GET | `/seller-applications/me` | Own application status |
| POST | `/orders` | Create an order |
| GET | `/orders/my-orders` | Own orders |
| GET | `/orders/:id` | Order details for the buyer, the seller or an admin |
| PATCH | `/orders/:id/cancel` | Cancel an unpaid order |
| PATCH | `/orders/:id/deliver` | Mark a shipped order as delivered (buyer or seller) |
| POST | `/payments/initiate` | Start a Stripe payment |
| POST | `/payments/verify` | Verify a payment |
| POST | `/reviews` | Review a delivered order |
| GET | `/reviews/me` | Own reviews |
| GET | `/analytics/user` | Buyer statistics |
| POST | `/chats/general` | Ask the AI assistant |

### Approved sellers

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| GET | `/listings/seller/me` | Own listings |
| POST | `/listings` | Create a listing |
| PATCH | `/listings/:id` | Update a listing |
| DELETE | `/listings/:id` | Delete a listing |
| GET | `/orders/my-sales` | Orders received |
| PATCH | `/orders/:id/ship` | Mark an order as shipped |
| GET | `/analytics/seller` | Seller statistics |

### Admins

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| GET | `/users` | All accounts |
| GET | `/users/email/:email` | Find an account by email |
| POST | `/users` | Create a user record |
| GET | `/admin/users` | All buyers |
| PATCH | `/admin/users/:id/ban` | Ban or unban |
| PATCH | `/admin/users/:id/promote` | Promote a buyer to seller |
| GET | `/admin/sellers` | Sellers and applications |
| PATCH | `/admin/sellers/:id/review` | Approve or reject a seller |
| PATCH | `/admin/sellers/:id/suspend` | Suspend a seller |
| GET | `/admin/listings` | All listings |
| PATCH | `/admin/listings/:id/status` | Approve, reject or remove a listing |
| PATCH | `/admin/listings/:id/featured` | Feature or unfeature a listing |
| GET | `/admin/orders` | All orders |
| PATCH | `/admin/orders/:id/refund` | Refund an order |
| GET | `/admin/transactions` | All payments |
| GET | `/admin/reviews` | All reviews |
| DELETE | `/admin/reviews/:id` | Remove a review |
| POST | `/categories` | Create a category |
| PATCH | `/categories/:id` | Update a category |
| DELETE | `/categories/:id` | Delete a category with no listings |
| GET | `/analytics/admin` | Platform statistics |

### Stripe

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| POST | `/payments/stripe/webhook` | Called by Stripe, checked by signature |

## Database Collections

`users`, `categories`, `listings`, `orders`, `payments`, `reviews` and `sellerApplications`

BetterAuth also keeps its own collections for sessions, accounts and signing keys.

## Folder Structure

```text
src/
  app.ts            Express app
  server.ts         Starts the server and prepares the database
  config/           Database and environment settings
  middlewares/      Authentication and role checks
  infrastructure/   Stripe client
  platform/         Shared request and error handling
  routes/           Connects all modules
  modules/          One folder for each feature
```

Each request moves through **routes → controller → service → model**.

## Author

**Raunak Biswas**

- GitHub: https://github.com/Raunak-1607
- LinkedIn: https://www.linkedin.com/in/raunak-biswas-622817420/
