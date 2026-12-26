import { handle } from "../../platform/http.ts";
import listingService from "./listing.service.ts";

const getPublicListings = handle((req) => {
  const read = (key: string) => String(req.query[key] ?? "").trim();
  return listingService.loadPublicListings({
    search: read("search"),
    category: read("category"),
    minPrice: read("minPrice"),
    maxPrice: read("maxPrice"),
    condition: read("condition"),
    location: read("location"),
    sort: read("sort"),
    page: read("page"),
    limit: read("limit"),
  });
});

const getPublicListing = handle((req) =>
  listingService.loadPublicListing(String(req.params.id))
);

const createListing = handle(
  (req, res) =>
    listingService.createListing(res.locals.userId, req.body ?? {}),
  201
);

const getMyListings = handle((_req, res) =>
  listingService.loadSellerListings(res.locals.userId)
);

const updateListing = handle((req, res) =>
  listingService.updateListing(
    String(req.params.id),
    res.locals.userId,
    req.body ?? {}
  )
);

const deleteListing = handle((req, res) =>
  listingService.deleteListing(String(req.params.id), res.locals.userId)
);

const getAllListings = handle((req) =>
  listingService.loadAllListings({
    search: String(req.query.search ?? "").trim(),
    status: String(req.query.status ?? ""),
    sort: String(req.query.sort ?? ""),
  })
);

const moderateListing = handle((req) =>
  listingService.moderateListing(String(req.params.id), req.body?.status)
);

const setFeatured = handle((req) =>
  listingService.setFeatured(String(req.params.id), req.body?.isFeatured)
);

export default {
  getPublicListing,
  getPublicListings,
  createListing,
  getMyListings,
  updateListing,
  deleteListing,
  getAllListings,
  moderateListing,
  setFeatured,
};
