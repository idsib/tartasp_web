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
		<label for={selectId} class="text-sm font-medium break-words text-chocolate-800">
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
		class="h-11 rounded-xl border border-cream-300 bg-white px-3 text-base text-chocolate-900 transition-colors
		       duration-[--duration-fast] outline-none focus:border-brand-500
		       focus:ring-2 focus:ring-brand-500/20 disabled:bg-cream-100
		       disabled:text-chocolate-400 dark:border-chocolate-300/70
		       dark:bg-cream-100 dark:focus:border-brand-400 dark:disabled:bg-cream-100"
	>
		{@render children()}
	</select>

	{#if hint}
		<p class="text-xs text-chocolate-500">{hint}</p>
	{/if}
</div>
