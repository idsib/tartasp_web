<script lang="ts">
	import Button from './button.svelte';

	/**
	 * In-page replacement for `window.confirm` / `window.alert`.
	 *
	 * Native `<dialog>` gives us the focus trap, the backdrop and Escape
	 * handling for free. The confirm button can submit an existing form
	 * (`confirmForm`) or run a callback (`onconfirm`), so the same component
	 * serves server actions and pure client-side transitions.
	 */

	let {
		open = false,
		title,
		description,
		confirmLabel = 'Eliminar',
		cancelLabel = 'Cancelar',
		busy = false,
		error = null,
		confirmForm,
		confirmVariant = 'danger',
		onconfirm,
		oncancel
	}: {
		open?: boolean;
		title: string;
		description: string;
		confirmLabel?: string;
		cancelLabel?: string;
		busy?: boolean;
		error?: string | null;
		/** Id of the form the confirm button submits. */
		confirmForm?: string;
		confirmVariant?: 'primary' | 'danger';
		onconfirm?: () => void;
		oncancel: () => void;
	} = $props();

	const uid = $props.id();
	const titleId = `${uid}-title`;
	const descriptionId = `${uid}-description`;

	let dialog: HTMLDialogElement | null = $state(null);

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) dialog.showModal();
		else if (!open && dialog.open) dialog.close();
	});
</script>

<dialog
	bind:this={dialog}
	role="alertdialog"
	aria-labelledby={titleId}
	aria-describedby={descriptionId}
	oncancel={(event) => {
		// Escape: keep the native close, but let the parent own `open`.
		event.preventDefault();
		if (!busy) oncancel();
	}}
	onclick={(event) => {
		// Click on the backdrop (dispatched to the dialog itself).
		if (event.target === dialog && !busy) oncancel();
	}}
	class="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-cream-300 bg-white p-0 text-chocolate-900 shadow-xl backdrop:bg-chocolate-950/40 dark:bg-cream-100"
>
	<!-- The padding lives on this inner box: clicks on it must not count as
	     backdrop clicks, or brushing the dialog edge would dismiss it. -->
	<div class="max-h-[85dvh] overflow-auto p-5">
		<h2 id={titleId} class="text-base font-semibold text-chocolate-900">{title}</h2>
		<p id={descriptionId} class="mt-2 text-sm text-chocolate-600">{description}</p>

		{#if error}
			<p
				class="mt-3 rounded-lg bg-status-danger/15 px-3 py-2 text-sm text-status-danger"
				role="alert"
			>
				{error}
			</p>
		{/if}

		<div class="mt-5 flex justify-end gap-2">
			<Button variant="secondary" onclick={oncancel} disabled={busy}>{cancelLabel}</Button>
			{#if confirmForm}
				<Button type="submit" form={confirmForm} variant={confirmVariant} loading={busy}>
					{confirmLabel}
				</Button>
			{:else}
				<Button variant={confirmVariant} onclick={onconfirm} loading={busy}>
					{confirmLabel}
				</Button>
			{/if}
		</div>
	</div>
</dialog>
