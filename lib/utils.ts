import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import type { Product } from "./types"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// ---------------------------------------------------------------------------
// Single reorder rule — Stock and Manager must always agree.
// A product needs reordering when on-hand stock is at or below its reorder
// point (minStockLevel). A missing/zero reorder point falls back to 5.
// ---------------------------------------------------------------------------
export const DEFAULT_REORDER_POINT = 5;

export function reorderPointOf(product: Pick<Product, "minStockLevel">): number {
  const rop = product.minStockLevel
  return typeof rop === "number" && rop > 0 ? rop : DEFAULT_REORDER_POINT
}

/** True when stock is at or below the reorder point (includes out-of-stock). */
export function needsReorder(
  product: Pick<Product, "minStockLevel" | "stockQuantity">
): boolean {
  return (product.stockQuantity ?? 0) <= reorderPointOf(product)
}

/** True when the product has no stock left. */
export function isOutOfStock(product: Pick<Product, "stockQuantity">): boolean {
  return (product.stockQuantity ?? 0) <= 0
}
