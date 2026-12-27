import { handle } from "../../platform/http.ts";
import wishlistService from "./wishlist.service.ts";

const getWishlist = handle((_req, res) =>
  wishlistService.loadWishlist(res.locals.userId)
);

const toggleWishlist = handle((req, res) =>
  wishlistService.toggleWishlist(
    res.locals.userId,
    String(req.params.listingId)
  )
);

export default { getWishlist, toggleWishlist };
