import { ListProductsQueryParams } from "@workspace/api-zod";

const INTEGER_QUERY_KEYS = new Set(["categoryId", "limit", "offset"]);
const BOOLEAN_QUERY_KEYS = new Set(["featured"]);

function isStrictProductQuery(value: Record<string, unknown>): boolean {
  const categoryId = value.categoryId;
  const limit = value.limit;
  const offset = value.offset;
  const featured = value.featured;
  const search = value.search;
  const validInteger = (candidate: unknown, minimum: number, maximum?: number) =>
    candidate === undefined ||
    (typeof candidate === "number" &&
      Number.isSafeInteger(candidate) &&
      candidate >= minimum &&
      (maximum === undefined || candidate <= maximum));

  if (
    !validInteger(categoryId, 1) ||
    !validInteger(limit, 1, 100) ||
    !validInteger(offset, 0) ||
    (featured !== undefined && typeof featured !== "boolean") ||
    (search !== undefined && typeof search !== "string")
  ) {
    return false;
  }

  return true;
}

function parseIntegerQueryValue(value: unknown): unknown {
  if (typeof value !== "string" || !/^-?\d+$/.test(value)) {
    return value;
  }

  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : value;
}

function parseBooleanQueryValue(value: unknown): unknown {
  if (value === "true") return true;
  if (value === "false") return false;
  return value;
}

/**
 * Express exposes query values as strings. Convert only values that are
 * unambiguously valid for the products contract; invalid values remain
 * untouched so the generated Zod schema can reject them.
 */
export function normalizeProductListQuery(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(raw as Record<string, unknown>).map(([key, value]) => {
      if (INTEGER_QUERY_KEYS.has(key)) {
        return [key, parseIntegerQueryValue(value)];
      }
      if (BOOLEAN_QUERY_KEYS.has(key)) {
        return [key, parseBooleanQueryValue(value)];
      }
      return [key, value];
    }),
  );
}

export function parseProductListQuery(raw: unknown) {
  const normalized = normalizeProductListQuery(raw);
  if (!isStrictProductQuery(normalized)) {
    // Force the generated schema down its normal failure path while keeping
    // one source of truth for the public query contract.
    return ListProductsQueryParams.safeParse({ categoryId: "invalid" });
  }
  return ListProductsQueryParams.safeParse(normalized);
}