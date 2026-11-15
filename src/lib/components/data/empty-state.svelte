<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		children,
		description
	}: {
		children: Snippet;
		description?: string;
	} = $props();
</script>

<div
	class="flex flex-col items-center justify-center gap-2
	       rounded-[--radius-card] border border-dashed border-cream-300
	       bg-cream-100/50 px-6 py-12 text-center"
>
	<div class="text-4xl" aria-hidden="true">🧁</div>
	<div class="text-sm font-medium text-chocolate-700">
		{@render children()}
	</div>
	{#if description}
		<p class="max-w-xs text-xs text-chocolate-500">{description}</p>
	{/if}
</div>
