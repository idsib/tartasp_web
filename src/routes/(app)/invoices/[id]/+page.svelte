<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import EmptyState from '#lib/components/data/empty-state.svelte';
	import InvoiceForm from '#lib/components/invoices/invoice-form.svelte';
	import { watchInvoice, type InvoiceDetailResult } from '#lib/client/invoices/repository.js';
	import { sync } from '#lib/stores/sync.svelte.js';
	import type { PageProps } from './$types';

	/**
	 * Reopen an invoice. Drafts stay editable; issued documents open read-only
	 * and can still be downloaded. The form is created only after the row is
	 * read, so its state starts from the saved invoice.
	 */

	let { data }: PageProps = $props();

	let result = $state<InvoiceDetailResult | null>(null);

	$effect(() => {
		const subscription = watchInvoice(page.params.id ?? '').subscribe({
			next: (value) => (result = value),
			error: (error) => console.error('No se pudo leer la factura', error)
		});
		void sync.sync();
		return () => subscription.unsubscribe();
	});
</script>

<svelte:head>
	<title>Factura · Tartas Paola</title>
</svelte:head>

<TopBar
	title={result?.state === 'ok' && result.detail.invoice.number
		? `Factura ${result.detail.invoice.number}`
		: 'Factura'}
	subtitle="Facturas"
	back={resolve('invoices')}
/>

<main class="mx-auto max-w-6xl px-4 py-4 pb-24">
	{#if result === null}
		<p class="py-8 text-center text-sm text-chocolate-500">Cargando factura…</p>
	{:else if result.state === 'ok'}
		{#key result.detail.invoice.id}
			<InvoiceForm
				initialInvoice={result.detail.invoice}
				initialLines={result.detail.lines}
				canWrite={data.user.permissions.includes('orders.write')}
			/>
		{/key}
	{:else}
		<EmptyState
			description="Puede que se haya eliminado o que aún no se haya sincronizado en este dispositivo."
		>
			{result.state === 'deleted' ? 'Esta factura está eliminada' : 'Factura no encontrada'}
		</EmptyState>
		<a
			href={resolve('invoices')}
			class="mt-4 inline-flex h-11 items-center justify-center rounded-xl bg-chocolate-100 px-4 text-sm font-medium text-chocolate-900 hover:bg-chocolate-200 dark:bg-cream-200"
		>
			Volver a facturas
		</a>
	{/if}
</main>
