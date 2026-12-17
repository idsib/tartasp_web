<script lang="ts">
	import { parseAmountToCents } from '#lib/core/money.js';

	/**
	 * Amount input in euros. The stored value is the **text** the person typed
	 * ("12,50"), and `parseAmountToCents()` turns it into integer minor units
	 * only when the form is submitted or a total is previewed. That keeps the
	 * typing experience natural (comma allowed) without float arithmetic.
	 */
	let {
		value = $bindable(''),
		label,
		name,
		required = false,
		disabled = false,
		placeholder = '0,00',
		hint,
		id
	}: {
		value?: string;
		label?: string;
		name?: string;
		required?: boolean;
		disabled?: boolean;
		placeholder?: string;
		hint?: string;
		id?: string;
	} = $props();

	const instanceId = $props.id();
	const inputId = $derived(id ?? `field-${name ?? instanceId}`);
	const invalid = $derived(value.trim() !== '' && parseAmountToCents(value) === null);
</script>

<div class="flex flex-col gap-1.5">
	{#if label}
		<label for={inputId} class="text-sm font-medium break-words text-chocolate-800">
			{label}
			{#if required}
				<span class="text-status-danger" aria-hidden="true">*</span>
			{/if}
		</label>
	{/if}

	<div class="relative">
		<input
			id={inputId}
			{name}
			{required}
			{disabled}
			{placeholder}
			inputmode="decimal"
			autocomplete="off"
			bind:value
			aria-invalid={invalid}
			class="h-11 w-full rounded-xl border bg-white px-3 pr-9 text-base text-chocolate-900 transition-colors
			       duration-[--duration-fast] outline-none placeholder:text-chocolate-400 focus:ring-2
			       dark:bg-cream-100
			       {invalid
				? 'border-status-danger focus:border-status-danger focus:ring-status-danger/25'
				: 'border-cream-300 focus:border-brand-500 focus:ring-brand-500/20 dark:border-chocolate-300/70 dark:focus:border-brand-400'}
			       disabled:bg-cream-100 disabled:text-chocolate-400 dark:disabled:bg-cream-100"
		/>
		<span
			class="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-chocolate-400"
			aria-hidden="true">€</span
		>
	</div>

	{#if invalid || hint}
		<p class="text-xs {invalid ? 'text-status-danger' : 'text-chocolate-500'}">
			{invalid ? 'Importe no válido' : hint}
		</p>
	{/if}
</div>
