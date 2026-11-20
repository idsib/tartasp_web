<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		children,
		class: className = ''
	}: {
		children: Snippet;
		class?: string;
	} = $props();
</script>

<div
	class="rounded-[--radius-card] border border-cream-300 bg-white shadow-sm
	       dark:bg-cream-100 {className}"
>
	{@render children()}
</div>
