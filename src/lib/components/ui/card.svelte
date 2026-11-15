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
	class="rounded-[--radius-card] border border-cream-300 bg-white
	       shadow-sm {className}"
>
	{@render children()}
</div>
