<script lang="ts">
	import Icon from '#lib/components/ui/icon.svelte';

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

	<div class="relative">
		{#if type === 'search'}
			<span
				class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-chocolate-400"
				aria-hidden="true"
			>
				<Icon name="search" class="size-4" />
			</span>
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
			class="h-11 w-full rounded-xl border px-3 text-base transition-colors duration-[--duration-fast]
				{type === 'search' ? 'pl-9' : ''}
				{type === 'date' ? 'text-center' : ''}
				{invalid
				? 'border-status-danger focus:border-status-danger'
				: 'border-cream-300 focus:border-brand-500 dark:border-chocolate-300/70 dark:focus:border-brand-400'}
				bg-white text-chocolate-900 outline-none placeholder:text-chocolate-400
				focus:ring-2
				dark:bg-cream-100
				{invalid ? 'focus:ring-status-danger/25' : 'focus:ring-brand-500/20'}
				disabled:bg-cream-100 disabled:text-chocolate-400 dark:disabled:bg-cream-100"
		/>
	</div>

	{#if hint}
		<p id={describedBy} class="text-xs {invalid ? 'text-status-danger' : 'text-chocolate-500'}">
			{hint}
		</p>
	{/if}
</div>
