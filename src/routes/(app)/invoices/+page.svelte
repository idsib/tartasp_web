<script lang="ts">
	import { resolve } from '$app/paths';
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import EmptyState from '#lib/components/data/empty-state.svelte';
	import StatusBadge from '#lib/components/data/status-badge.svelte';
	import Icon from '#lib/components/ui/icon.svelte';
	import { watchInvoicesOverview, type InvoiceOverview } from '#lib/client/invoices/repository.js';
	import { sync } from '#lib/stores/sync.svelte.js';
	import { formatMoney } from '#lib/core/money.js';
	import type { PageProps } from './$types';

	/**
	 * Invoice list, inside Pedidos. Reads from Dexie so it works offline; the
	 * total shown is always derived from the cached lines, never stored twice.
	 */

	let { data }: PageProps = $props();

	const canRead = $derived(data.user.permissions.includes('orders.read'));
	const canWrite = $derived(data.user.permissions.includes('orders.write'));

	let invoices = $state<InvoiceOverview[]>([]);
	let loaded = $state(false);

	$effect(() => {
		const subscription = watchInvoicesOverview().subscribe({
			next: (rows) => {
				invoices = rows;
				loaded = true;
			},
			error: (error) => {
				console.error('No se pudo leer la lista de facturas', error);
				loaded = true;
			}
		});
		void sync.sync();
		return () => subscription.unsubscribe();
	});

	const drafts = $derived(invoices.filter(({ invoice }) => invoice.status === 'draft'));
	const issued = $derived(invoices.filter(({ invoice }) => invoice.status === 'issued'));

	function formatDate(iso: string): string {
		const [year, month, day] = iso.split('-');
		return `${day}/${month}/${year}`;
	}
</script>

<svelte:head>
	<title>Facturas · Tartas Paola</title>
</svelte:head>

<TopBar title="Facturas" subtitle="Pedidos" back={resolve('orders')} />

<main class="mx-auto max-w-2xl px-4 py-5 pb-28 lg:max-w-6xl">
	<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
		<div>
			<p class="text-sm text-chocolate-500">
				{invoices.length === 1 ? '1 factura' : `${invoices.length} facturas`}
				{#if drafts.length > 0}
					· {drafts.length === 1 ? '1 borrador' : `${drafts.length} borradores`}
				{/if}
			</p>
		</div>
		<div class="flex min-w-0 flex-wrap items-center gap-2">
			<a
				href={resolve('orders')}
				class="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-chocolate-100 px-3.5 text-sm font-medium text-chocolate-900 transition-colors hover:bg-chocolate-200 dark:bg-cream-200 dark:hover:bg-cream-300"
			>
				<Icon name="arrow-left" class="size-4" />
				<span>Pedidos</span>
			</a>
			{#if canWrite}
				<a
					href={resolve('invoices/new')}
					class="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-medium text-white shadow-sm shadow-brand-600/20 transition-all hover:bg-brand-700 active:scale-[0.98] dark:hover:bg-brand-500"
				>
					<Icon name="plus" class="size-4" />
					<span>Nueva factura</span>
				</a>
			{/if}
		</div>
	</div>

	{#if !canRead}
		<EmptyState description="Pide a un administrador que active el permiso de pedidos.">
			Sin acceso a facturas
		</EmptyState>
	{:else if !loaded}
		<p class="py-8 text-center text-sm text-chocolate-500">Cargando facturas…</p>
	{:else if invoices.length === 0}
		<EmptyState description="Crea una factura manual o impórtala de un pedido de empresa.">
			Todavía no hay facturas
		</EmptyState>
	{:else}
		{#each [{ title: 'Borradores', rows: drafts }, { title: 'Emitidas', rows: issued }] as group (group.title)}
			{#if group.rows.length > 0}
				<section class="mb-5" aria-label={group.title}>
					<h2 class="mb-2.5 text-xs font-semibold tracking-wider text-chocolate-500 uppercase">
						{group.title}
					</h2>
					<ul class="flex flex-col gap-2">
						{#each group.rows as { invoice, totals } (invoice.id)}
							<li>
								<a
									href={resolve('/(app)/invoices/[id]', { id: invoice.id })}
									class="surface-card surface-card-interactive flex items-start justify-between gap-3 p-3.5"
								>
									<div class="min-w-0 flex-1">
										<div class="flex flex-wrap items-center gap-2">
											<span class="font-mono text-xs text-chocolate-500">
												{invoice.number ?? 'Sin número'}
											</span>
											<StatusBadge
												value={invoice.status === 'issued' ? 'Emitida' : 'Borrador'}
												variant={invoice.status === 'issued' ? 'ok' : 'warn'}
											/>
										</div>
										<p class="mt-1 truncate text-sm font-medium text-chocolate-900">
											{invoice.customerName}
										</p>
										<p class="mt-0.5 text-xs text-chocolate-500">
											{formatDate(invoice.issuedAt)}
											{#if invoice.customerTaxId}
												· {invoice.customerTaxId}
											{/if}
										</p>
									</div>
									<p class="shrink-0 text-sm font-semibold text-chocolate-900 tabular-nums">
										{formatMoney(totals.total)}
									</p>
								</a>
							</li>
						{/each}
					</ul>
				</section>
			{/if}
		{/each}
	{/if}
</main>
