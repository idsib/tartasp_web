<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		value = $bindable(''),
		label,
		name,
		required = false,
		disabled = false,
		hint,
		id,
		children
	}: {
		value?: string;
		label?: string;
		name?: string;
		required?: boolean;
		disabled?: boolean;
		hint?: string;
		id?: string;
		children: Snippet;
	} = $props();

	const instanceId = $props.id();
	const selectId = $derived(id ?? `field-${name ?? instanceId}`);
</script>

<div class="flex flex-col gap-1.5">
	{#if label}
		<label for={selectId} class="text-sm font-medium text-chocolate-800">
			{label}
			{#if required}
				<span class="text-status-danger" aria-hidden="true">*</span>
			{/if}
		</label>
	{/if}

	<select
		id={selectId}
		{name}
		{required}
		{disabled}
		bind:value
		class="h-11 rounded-lg border border-cream-300 bg-white px-3 text-base text-chocolate-900
		       outline-none focus:border-chocolate-600 focus:ring-2 focus:ring-chocolate-600/30
		       disabled:bg-cream-100 disabled:text-chocolate-400 dark:bg-cream-200"
	>
		{@render children()}
	</select>

	{#if hint}
		<p class="text-xs text-chocolate-500">{hint}</p>
	{/if}
</div>
