<script lang="ts">
	let {
		value = $bindable(''),
		type = 'text',
		label,
		name,
		placeholder,
		required = false,
		disabled = false,
		invalid = false,
		hint,
		id,
		inputmode,
		autocomplete,
		list,
		oninput
	}: {
		value?: string | number;
		type?: 'text' | 'email' | 'password' | 'number' | 'tel' | 'date' | 'time' | 'search';
		label?: string;
		name?: string;
		placeholder?: string;
		required?: boolean;
		disabled?: boolean;
		invalid?: boolean;
		hint?: string;
		id?: string;
		/** e.g. "decimal" so iOS shows the numeric keypad. */
		inputmode?: 'text' | 'decimal' | 'numeric' | 'tel' | 'email';
		/** Standard HTML autocomplete token, e.g. "email" or "current-password". */
		autocomplete?: import('svelte/elements').FullAutoFill;
		/** Id of a <datalist> that offers suggestions for this input. */
		list?: string;
		/** Called on every keystroke, for fields that drive other fields. */
		oninput?: (event: Event) => void;
	} = $props();

	// Stable id so `<label for>` and `<input id>` always match. Derived so a
	// changed `id`/`name` prop stays in sync instead of freezing the first value.
	const instanceId = $props.id();
	const inputId = $derived(id ?? `field-${name ?? instanceId}`);
	const describedBy = $derived(hint ? `${inputId}-hint` : undefined);
</script>

<div class="flex flex-col gap-1.5">
	{#if label}
		<label for={inputId} class="text-sm font-medium text-chocolate-800">
			{label}
			{#if required}
				<span class="text-status-danger" aria-hidden="true">*</span>
			{/if}
		</label>
	{/if}

	<input
		id={inputId}
		{name}
		{type}
		{placeholder}
		{required}
		{disabled}
		{inputmode}
		{autocomplete}
		{list}
		{oninput}
		aria-invalid={invalid}
		aria-describedby={describedBy}
		bind:value
		class="h-11 rounded-lg border px-3 text-base
			{invalid
			? 'border-status-danger focus:border-status-danger'
			: 'border-cream-300 focus:border-chocolate-600'}
			bg-white text-chocolate-900
			outline-none
			focus:ring-2 dark:bg-cream-200
			{invalid ? 'focus:ring-status-danger/30' : 'focus:ring-chocolate-600/30'}
			disabled:bg-cream-100 disabled:text-chocolate-400"
	/>

	{#if hint}
		<p id={describedBy} class="text-xs {invalid ? 'text-status-danger' : 'text-chocolate-500'}">
			{hint}
		</p>
	{/if}
</div>
