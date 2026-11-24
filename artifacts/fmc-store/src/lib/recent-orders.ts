const KEY = "fmc_recent_orders";

export function getRecentOrders(): number[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((n): n is number => typeof n === "number" && n > 0).slice(0, 10) : [];
  } catch {
    return [];
  }
}

export function rememberOrder(id: number) {
  const list = [id, ...getRecentOrders().filter((x) => x !== id)].slice(0, 10);
  localStorage.setItem(KEY, JSON.stringify(list));
}
