/**
 * Color-scheme state (light/dark), with Svelte 5 runes.
 *
 * Exposed as a shared reactive singleton (same pattern as `sync`) so any
 * component can read `theme.mode` / call `theme.toggle()` without context
 * providers. Persistence + the `dark` class on <html> live here AND in a tiny
 * inline script in `app.html` (so the very first paint already has the right
 * scheme and there is no flash of the wrong theme).
 */

export type ThemeMode = 'light' | 'dark';

const STORAGE_KEY = 'tartaspaola-theme';

function initialMode(): ThemeMode {
	if (typeof window === 'undefined') return 'light';
	try {
		const stored = window.localStorage.getItem(STORAGE_KEY);
		if (stored === 'light' || stored === 'dark') return stored;
	} catch {
		// Private browsing / disabled storage: fall through to the OS preference.
	}
	return typeof window.matchMedia === 'function' &&
		window.matchMedia('(prefers-color-scheme: dark)').matches
		? 'dark'
		: 'light';
}

class ThemeState {
	mode = $state<ThemeMode>(initialMode());

	constructor() {
		if (typeof window !== 'undefined') {
			this.applyToDocument(this.mode);
		}
	}

	private applyToDocument(mode: ThemeMode): void {
		window.document.documentElement.classList.toggle('dark', mode === 'dark');
		const meta = window.document.querySelector('meta[name="theme-color"]');
		if (meta) {
			meta.setAttribute('content', mode === 'dark' ? '#000000' : '#fcf8f4');
		}
	}

	setMode(mode: ThemeMode): void {
		this.mode = mode;
		if (typeof window !== 'undefined') {
			this.applyToDocument(mode);
			try {
				window.localStorage.setItem(STORAGE_KEY, mode);
			} catch {
				// Storage unavailable: the choice simply won't persist.
			}
		}
	}

	toggle(): void {
		this.setMode(this.mode === 'dark' ? 'light' : 'dark');
	}
}

export const theme = new ThemeState();
