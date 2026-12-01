// NEXORA POS - PIN verification (PBKDF2-SHA256 via WebCrypto, no external dependency)
// Stored format: pbkdf2$<iterations>$<saltHex>$<hashHex>

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

// Constant-time comparison of two hex digests
function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyPin(pin: string, stored: string): Promise<boolean> {
  if (!pin || !stored) return false;

  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;

  const iterations = parseInt(parts[1], 10);
  const salt = hexToBytes(parts[2]);
  const expected = parts[3];

  if (!Number.isFinite(iterations) || iterations < 10000 || salt.length === 0) return false;

  // WebCrypto requires a secure context (HTTPS or localhost)
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Secure context required for PIN verification (use HTTPS or localhost).');
  }

  try {
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(pin),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
      key,
      256
    );
    return safeEqualHex(bytesToHex(new Uint8Array(bits)), expected);
  } catch (err) {
    if (err instanceof Error && err.message.includes('Secure context')) throw err;
    console.error('[PinAuth] verification failed:', err);
    return false;
  }
}

// Hash a PIN for storage (used when creating or rotating a staff PIN)
export async function hashPin(pin: string, userId: string): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Secure context required to hash a PIN (use HTTPS or localhost).');
  }
  const iterations = 100000;
  const salt = new TextEncoder().encode(`nexora:${userId}`);
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    256
  );
  return `pbkdf2$${iterations}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(bits))}`;
}
