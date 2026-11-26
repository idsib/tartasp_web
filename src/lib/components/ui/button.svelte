<script lang="ts">
	import type { Snippet } from 'svelte';

	type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
	type Size = 'sm' | 'md' | 'lg';

	let {
		variant = 'primary',
		size = 'md',
		type = 'button',
		disabled = false,
		loading = false,
		fullWidth = false,
		form,
		onclick,
		children
	}: {
		variant?: Variant;
		size?: Size;
		type?: 'button' | 'submit' | 'reset';
		disabled?: boolean;
		loading?: boolean;
		fullWidth?: boolean;
		/** Associates the button with a form elsewhere in the document. */
		form?: string;
		onclick?: (event: MouseEvent) => void;
		children: Snippet;
	} = $props();

	/**
	 * Touch targets: `md`/`lg` are >= 44px tall, which is the minimum
	 * comfortable tap size on a tablet in a busy kitchen.
	 */
	const sizes: Record<Size, string> = {
		sm: 'h-9 px-3 text-sm',
		md: 'h-11 px-4 text-sm',
		lg: 'h-12 px-6 text-base'
	};

	const variants: Record<Variant, string> = {
		primary:
			'bg-brand-600 text-white shadow-sm shadow-brand-600/20 hover:bg-brand-700 active:bg-brand-800 dark:bg-brand-600 dark:shadow-brand-500/15 dark:hover:bg-brand-500 dark:active:bg-brand-400',
		secondary:
			'bg-chocolate-100 text-chocolate-900 hover:bg-chocolate-200 active:bg-chocolate-300 dark:bg-cream-200 dark:text-chocolate-900 dark:hover:bg-cream-300',
		ghost:
			'bg-transparent text-chocolate-700 hover:bg-chocolate-100 active:bg-chocolate-200 dark:text-chocolate-700 dark:hover:bg-white/8 dark:active:bg-white/12',
		danger:
			'bg-status-danger text-white shadow-sm shadow-status-danger/20 hover:opacity-90 active:opacity-80'
	};

	const isDisabled = $derived(disabled || loading);
</script>

<button
	{type}
	{form}
	class="inline-flex items-center justify-center gap-2 rounded-xl font-medium
	       transition-all duration-[--duration-fast] select-none focus-visible:outline-2
	       focus-visible:outline-offset-2 focus-visible:outline-brand-600 active:scale-[0.98]
	       disabled:pointer-events-none disabled:opacity-50
	       {fullWidth ? 'w-full' : ''} {sizes[size]} {variants[variant]}"
	disabled={isDisabled}
	aria-busy={loading}
	{onclick}
>
	{#if loading}
		<span
			class="size-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"
			aria-hidden="true"
		></span>
	{/if}
	{@render children()}
</button>
