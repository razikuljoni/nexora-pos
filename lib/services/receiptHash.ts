// NEXORA POS - Cryptographic receipt integrity hash (SHA-256 over canonical sale payload)
import type { Sale } from '../types';

// Deterministic, order-independent serialization of the sale's money-bearing fields
export function canonicalizeSale(sale: Sale): string {
  const items = sale.items
    .map(i => `${i.cartItemId}:${i.productId}:${i.quantity}:${i.total.toFixed(2)}`)
    .slice()
    .sort()
    .join(',');

  return [
    sale.orderNumber,
    sale.subtotal.toFixed(2),
    sale.discountTotal.toFixed(2),
    sale.taxTotal.toFixed(2),
    sale.total.toFixed(2),
    sale.createdAt,
    sale.registerId,
    sale.locationId,
    items,
  ].join('|');
}

// SHA-256 hex digest of the canonical sale payload
export async function computeReceiptHash(sale: Sale): Promise<string> {
  const payload = canonicalizeSale(sale);

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
    return Array.from(new Uint8Array(digest))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }

  // Non-crypto fallback (only when SubtleCrypto is unavailable, e.g. insecure context)
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < payload.length; i++) {
    h1 = Math.imul(h1 ^ payload.charCodeAt(i), 0x01000193);
    h2 = Math.imul(h2 + payload.charCodeAt(i), 0x85ebca6b);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

// Short display form used on thermal receipts / QR links
export function shortReceiptHash(fullHash: string, orderNumber: string): string {
  const suffix = orderNumber.replace(/[^0-9]/g, '').slice(-4) || '0000';
  return `NEX-VRF-${suffix}-${fullHash.slice(0, 4).toUpperCase()}`;
}
