import { and, eq, inArray, type SQL } from "drizzle-orm";
import {
  db,
  productMediaTable,
  type ProductMedia as ProductMediaRecord,
} from "@workspace/db";

export type ProductMediaType = "image" | "360" | "model";
export type ProductMediaPublication = "draft" | "published";

export type ProductMediaInput = {
  type: ProductMediaType;
  url: string;
  order?: number;
  primary?: boolean;
  alt?: string | null;
  poster?: string | null;
  publication?: ProductMediaPublication;
};

export type ProductMediaOutput = {
  id: number;
  type: ProductMediaType;
  url: string;
  order: number;
  primary: boolean;
  alt: string | null;
  poster: string | null;
  publication: ProductMediaPublication;
};

/**
 * Treat the submitted array as a replacement. Ordering is stable when two
 * assets have the same order, and exactly one asset is primary whenever the
 * replacement is non-empty.
 */
export function normalizeProductMedia(input: readonly ProductMediaInput[]): ProductMediaInput[] {
  const ordered = input
    .map((asset, index) => ({ asset, index }))
    .sort((a, b) => (a.asset.order ?? a.index) - (b.asset.order ?? b.index))
    .map(({ asset }) => asset);
  const primaryIndex = ordered.findIndex((asset) => asset.primary === true);
  const effectivePrimaryIndex = primaryIndex >= 0 ? primaryIndex : ordered.length > 0 ? 0 : -1;

  return ordered.map((asset, index) => ({
    ...asset,
    order: index,
    primary: index === effectivePrimaryIndex,
    publication: asset.publication ?? "published",
  }));
}

export async function findProductMedia(productIds: number[], publicOnly: boolean): Promise<ProductMediaRecord[]> {
  if (productIds.length === 0) return [];

  const filters: SQL[] = [inArray(productMediaTable.productId, productIds)];
  if (publicOnly) {
    filters.push(eq(productMediaTable.publication, "published"));
  }

  return db
    .select()
    .from(productMediaTable)
    .where(and(...filters))
    .orderBy(productMediaTable.order, productMediaTable.id);
}

function toOutput(asset: ProductMediaRecord): ProductMediaOutput {
  return {
    id: asset.id,
    type: asset.type,
    url: asset.url,
    order: asset.order,
    primary: asset.primary,
    alt: asset.alt,
    poster: asset.poster,
    publication: asset.publication,
  };
}

function withConsistentPrimary(media: ProductMediaOutput[]): ProductMediaOutput[] {
  const primaryIndex = media.findIndex((asset) => asset.primary);
  const effectivePrimaryIndex = primaryIndex >= 0 ? primaryIndex : media.length > 0 ? 0 : -1;
  return media.map((asset, index) => ({ ...asset, primary: index === effectivePrimaryIndex }));
}

export function productMediaForResponse(
  media: ProductMediaRecord[],
  imageUrl: string | null,
  publicOnly: boolean,
): ProductMediaOutput[] {
  // A legacy imageUrl remains a published image until the product receives
  // relational media. No data migration is required.
  if (media.length === 0 && imageUrl) {
    return [{
      id: 0,
      type: "image",
      url: imageUrl,
      order: 0,
      primary: true,
      alt: null,
      poster: null,
      publication: "published",
    }];
  }

  const visible = publicOnly
    ? media.filter((asset) => asset.publication === "published")
    : media;
  return withConsistentPrimary(visible.map(toOutput));
}

export function groupProductMedia(media: ProductMediaRecord[]): Map<number, ProductMediaRecord[]> {
  const grouped = new Map<number, ProductMediaRecord[]>();
  for (const asset of media) {
    const existing = grouped.get(asset.productId);
    if (existing) {
      existing.push(asset);
    } else {
      grouped.set(asset.productId, [asset]);
    }
  }
  return grouped;
}