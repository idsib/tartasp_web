/**
 * Explicit result type for operations that can fail for *expected* reasons
 * (validation, business rules, offline queue full, conflict). Throwing is
 * reserved for programmer errors and unexpected states.
 *
 * This is what lets the sync engine report per-item outcomes without a
 * try/catch that would also swallow real bugs.
 */

export type Ok<T> = { readonly ok: true; readonly value: T };
export type Err<E> = { readonly ok: false; readonly error: E };
export type Result<T, E = string> = Ok<T> | Err<E>;

export const ok = <T>(value: T): Ok<T> => ({ ok: true, value });
export const err = <E>(error: E): Err<E> => ({ ok: false, error });

/** Unwrap an `Ok` or throw; use only where failure is genuinely impossible. */
export function unwrap<T, E>(result: Result<T, E>): T {
	if (result.ok) return result.value;
	throw new Error(`unexpected error: ${String(result.error)}`);
}

/** Map over the success channel. */
export function mapResult<T, U, E>(result: Result<T, E>, fn: (value: T) => U): Result<U, E> {
	return result.ok ? ok(fn(result.value)) : result;
}

/** True when every result in the list is an `Ok`. */
export function allOk<T, E>(results: readonly Result<T, E>[]): boolean {
	return results.every((result) => result.ok);
}
