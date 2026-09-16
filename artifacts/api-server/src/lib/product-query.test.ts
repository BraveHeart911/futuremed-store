import assert from "node:assert/strict";
import test from "node:test";
import { ListProductsQueryParams } from "@workspace/api-zod";
import { normalizeProductListQuery, parseProductListQuery } from "./product-query";

test("normalizes numeric and boolean query strings without weakening validation", () => {
  const normalized = normalizeProductListQuery({
    categoryId: "12",
    search: "SKU-12",
    featured: "false",
    limit: "20",
    offset: "0",
  });

  assert.deepEqual(normalized, {
    categoryId: 12,
    search: "SKU-12",
    featured: false,
    limit: 20,
    offset: 0,
  });
  assert.deepEqual(ListProductsQueryParams.safeParse(normalized).success, true);
  assert.deepEqual(parseProductListQuery({
    categoryId: "12",
    search: "SKU-12",
    featured: "false",
    limit: "20",
    offset: "0",
  }).success, true);
});

test("leaves invalid query values for strict Zod rejection", () => {
  const normalized = normalizeProductListQuery({
    categoryId: "null",
    featured: "not-a-boolean",
    limit: "many",
  });

  assert.equal(ListProductsQueryParams.safeParse(normalized).success, false);
});

test("rejects an invalid boolean even though Zod boolean coercion is permissive", () => {
  const normalized = normalizeProductListQuery({ featured: "not-a-boolean" });
  assert.equal(ListProductsQueryParams.safeParse(normalized).success, false);
  assert.equal(parseProductListQuery({ featured: "not-a-boolean" }).success, false);
});

test("keeps empty search valid while preserving omitted filters", () => {
  const normalized = normalizeProductListQuery({ search: "" });
  assert.deepEqual(normalized, { search: "" });
  assert.deepEqual(parseProductListQuery({ search: "" }).success, true);
});