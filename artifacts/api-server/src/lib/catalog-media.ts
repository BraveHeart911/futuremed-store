import type { ProductMediaOutput } from "./product-media";

/** URLs never disclose filesystem paths. Authorization is rechecked for every image/model request. */
export function protectedProductMedia(media: ProductMediaOutput[], productId: number) {
  return media.map(m => ({
    ...m,
    url: m.id > 0 ? `/api/catalog-media/${m.id}` : `/api/catalog-media/product/${productId}`,
    poster: m.poster && m.id > 0 ? `/api/catalog-media/${m.id}/poster` : null,
  }));
}
