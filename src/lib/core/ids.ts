/**
 * Identifier and human-readable code generation.
 *
 * Two different needs, deliberately separated:
 *  - `uuid()`: client-generated primary key. Dexie (IndexedDB) cannot rely on
 *    a server default, so the client mints a UUID and the server accepts it.
 *    This is what makes the offline write queue work at all.
 *  - `sequentialCode()`: the display/business code (`PED-26-00001`). These are
 *    assigned by the server (see `next_code()` in PostgreSQL) so they are gap
 *    free and race-free. The client never invents them.
 */

/** RFC 4122 v4 UUID, using the platform crypto API when available. */
export function uuid(): string {
	const cryptoApi = globalThis.crypto;
	if (!cryptoApi?.randomUUID) return uuidFromBytes(randomBytes(16));
	return cryptoApi.randomUUID();
}

/** cryptographically secure random bytes, sized to `length`. */
function randomBytes(length: number): Uint8Array {
	const buffer = new Uint8Array(length);
	const cryptoApi = globalThis.crypto;
	if (cryptoApi?.getRandomValues) {
		cryptoApi.getRandomValues(buffer);
		return buffer;
	}
	// Fallback (non-cryptographic) — only for environments without WebCrypto.
	for (let index = 0; index < length; index++) {
		buffer[index] = Math.floor(Math.random() * 256);
	}
	return buffer;
}

function uuidFromBytes(bytes: Uint8Array): string {
	// RFC 4122: set version 4 and variant bits.
	const version = (bytes[6] ?? 0) & 0x0f;
	const variant = (bytes[8] ?? 0) & 0x3f;
	bytes[6] = version | 0x40;
	bytes[8] = variant | 0x80;
	const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Prefix for each document family (kept in sync with `docs/architecture.md`). */
export const CODE_PREFIXES = {
	order: 'PED',
	purchaseOrder: 'CMP',
	productionOrder: 'PRO',
	stockCount: 'CNT'
} as const;

export type DocumentKind = keyof typeof CODE_PREFIXES;

/** Human-readable code shape: `PED-26-00001`. */
export function documentCode(kind: DocumentKind, sequence: number, year?: number): string {
	const prefix = CODE_PREFIXES[kind];
	const yy = (year ?? new Date().getFullYear()).toString().slice(-2);
	return `${prefix}-${yy}-${String(sequence).padStart(5, '0')}`;
}

/** Parse a document code back into its parts, or `null` when malformed. */
export function parseDocumentCode(code: string): { kind: DocumentKind; sequence: number } | null {
	const match = /^(PED|CMP|PRO|CNT)-\d{2}-(\d{5})$/.exec(code);
	if (!match?.[1] || !match[2]) return null;
	const kind = match[1] as DocumentKind;
	const sequence = Number.parseInt(match[2], 10);
	return { kind, sequence };
}
