import assert from "node:assert/strict";
import test from "node:test";
import { normalizeProductMedia, productMediaForResponse, type ProductMediaInput } from "./product-media";

test("replacement media gets stable order and one primary asset", () => {
  const input: ProductMediaInput[] = [
    { type: "image", url: "back.jpg", order: 2 },
    { type: "image", url: "front.jpg", order: 0 },
    { type: "image", url: "side.jpg", order: 1, primary: true },
  ];

  assert.deepEqual(normalizeProductMedia(input), [
    { type: "image", url: "front.jpg", order: 0, primary: false, publication: "published" },
    { type: "image", url: "side.jpg", order: 1, primary: true, publication: "published" },
    { type: "image", url: "back.jpg", order: 2, primary: false, publication: "published" },
  ]);
});

test("published public output excludes drafts and repairs primary selection", () => {
  const media = [
    {
      id: 1,
      productId: 10,
      type: "image" as const,
      url: "draft.jpg",
      order: 0,
      primary: true,
      alt: null,
      poster: null,
      publication: "draft" as const,
      createdAt: new Date(),
    },
    {
      id: 2,
      productId: 10,
      type: "image" as const,
      url: "published.jpg",
      order: 1,
      primary: false,
      alt: "Published",
      poster: null,
      publication: "published" as const,
      createdAt: new Date(),
    },
  ];

  assert.deepEqual(productMediaForResponse(media, null, true), [{
    id: 2,
    type: "image",
    url: "published.jpg",
    order: 1,
    primary: true,
    alt: "Published",
    poster: null,
    publication: "published",
  }]);
});

test("legacy imageUrl is a published primary fallback without relational rows", () => {
  assert.deepEqual(productMediaForResponse([], "legacy.jpg", true), [{
    id: 0,
    type: "image",
    url: "legacy.jpg",
    order: 0,
    primary: true,
    alt: null,
    poster: null,
    publication: "published",
  }]);
  assert.deepEqual(productMediaForResponse([], null, false), []);
});