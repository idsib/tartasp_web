<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from '#lib/components/ui/icon.svelte';

	let {
		children,
		description
	}: {
		children: Snippet;
		description?: string;
	} = $props();
</script>

<div class="flex flex-col items-center justify-center gap-3 px-6 py-10 text-center">
	<div
		class="flex size-16 items-center justify-center rounded-2xl bg-brand-500/10 text-brand-600 ring-1 ring-brand-500/20 dark:bg-brand-400/12 dark:text-brand-300 dark:ring-brand-300/20"
		aria-hidden="true"
	>
		<Icon name="cupcake" class="size-8" />
	</div>
	<div class="text-sm font-semibold text-chocolate-800">
		{@render children()}
	</div>
	{#if description}
		<p class="max-w-xs text-xs leading-relaxed text-chocolate-500">{description}</p>
	{/if}
</div>
