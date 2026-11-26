<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { enhance } from '$app/forms';
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import EmptyState from '#lib/components/data/empty-state.svelte';
	import Button from '#lib/components/ui/button.svelte';
	import Icon from '#lib/components/ui/icon.svelte';
	import ConfirmDialog from '#lib/components/ui/confirm-dialog.svelte';
	import { watchCustomersOverview, type CustomerOverview } from '#lib/client/orders/repository.js';
	import { sync } from '#lib/stores/sync.svelte.js';
	import type { PageProps } from './$types';

	/**
	 * Customer management.
	 *
	 * Lists active customers with how many orders they have, so old customers
	 * that no longer order can be removed from the picker without losing their
	 * order history.
	 */

	let { data, form }: PageProps = $props();

	let customers = $state<CustomerOverview[]>([]);
	let loaded = $state(false);
	let pendingDelete = $state<CustomerOverview | null>(null);
	let deleting = $state(false);
	let deleteError = $state<string | null>(null);

	const deletedName = $derived(page.url.searchParams.get('deleted'));
	const canWrite = $derived(data.user.permissions.includes('orders.write'));

	const deleteDescription = $derived.by(() => {
		if (!pendingDelete) return '';
		const count = pendingDelete.orderCount;
		if (count === 0) return 'Dejará de aparecer en la lista de clientes y al crear pedidos.';
		return count === 1
			? 'Tiene 1 pedido registrado. El pedido se conserva y seguirá mostrando su nombre.'
			: `Tiene ${count} pedidos registrados. Los pedidos se conservan y seguirán mostrando su nombre.`;
	});

	$effect(() => {
		const subscription = watchCustomersOverview().subscribe({
			next: (rows) => {
				customers = rows;
				loaded = true;
			},
			error: (error) => {
				console.error('No se pudo leer la lista de clientes', error);
				loaded = true;
			}
		});

		void sync.sync();
		return () => subscription.unsubscribe();
	});

	function dismissBanner() {
		void goto(resolve('orders/customers'), { replaceState: true });
	}

	function orderCountLabel(count: number): string {
		if (count === 0) return 'Sin pedidos';
		return count === 1 ? '1 pedido' : `${count} pedidos`;
	}
</script>

<svelte:head>
	<title>Clientes · Tartas Paola</title>
</svelte:head>

<TopBar title="Clientes" />

<main class="mx-auto max-w-2xl px-4 py-5 pb-28">
	<div class="mb-4 flex items-center justify-between gap-3">
		<a
			href={resolve('orders')}
			class="-ml-2 inline-flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-chocolate-600 transition-colors hover:bg-chocolate-100 dark:hover:bg-white/8"
		>
			<Icon name="arrow-left" class="size-4" />
			<span>Pedidos</span>
		</a>
		<a
			href={resolve('orders/new')}
			class="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-medium text-white shadow-sm shadow-brand-600/20 transition-all hover:bg-brand-700 active:scale-[0.98] dark:bg-brand-600 dark:hover:bg-brand-500"
		>
			<Icon name="plus" class="size-4" />
			<span>Nuevo pedido</span>
		</a>
	</div>

	{#if deletedName}
		<div
			class="mb-4 flex items-center justify-between gap-3 rounded-xl bg-chocolate-100 px-3.5 py-2.5 text-sm text-chocolate-700 dark:bg-cream-200"
			role="status"
		>
			<p>Cliente <strong class="font-semibold">{deletedName}</strong> eliminado.</p>
			<button
				type="button"
				class="inline-flex size-7 shrink-0 items-center justify-center rounded-lg hover:bg-chocolate-200 dark:hover:bg-white/10"
				onclick={dismissBanner}
				aria-label="Cerrar"
			>
				<Icon name="close" class="size-4" />
			</button>
		</div>
	{/if}

	<p class="mb-3 text-sm text-chocolate-500">
		{customers.length === 1 ? '1 cliente' : `${customers.length} clientes`}
		{#if customers.length > 0}
			· los eliminados dejan de aparecer al crear pedidos
		{/if}
	</p>

	{#if !loaded}
		<p class="py-8 text-center text-sm text-chocolate-500">Cargando clientes…</p>
	{:else if customers.length === 0}
		<EmptyState
			description="Los clientes se crean al registrar un pedido. Este listado sirve para retirar los que ya no piden."
		>
			No hay clientes
		</EmptyState>
	{:else}
		<ul class="flex flex-col gap-2">
			{#each customers as entry (entry.customer.id)}
				<li class="surface-card flex items-center justify-between gap-3 p-3.5">
					<div class="min-w-0 flex-1">
						<p class="truncate text-sm font-medium text-chocolate-900">{entry.customer.name}</p>
						<p class="mt-0.5 truncate text-xs text-chocolate-500">
							{[entry.customer.phone, entry.customer.email].filter(Boolean).join(' · ') ||
								'Sin teléfono ni email'}
						</p>
						<p class="mt-0.5 text-xs text-chocolate-500">{orderCountLabel(entry.orderCount)}</p>
					</div>

					{#if canWrite}
						<Button
							variant="ghost"
							size="sm"
							onclick={() => {
								deleteError = null;
								pendingDelete = entry;
							}}
						>
							Eliminar
						</Button>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}

	<form
		id="delete-customer-form"
		method="POST"
		action="?/delete"
		use:enhance={() => {
			deleting = true;
			deleteError = null;
			return async ({ result, update }) => {
				if (result.type === 'redirect') await sync.sync();
				deleting = false;
				if (result.type === 'failure') {
					await update();
				} else if (result.type === 'error') {
					deleteError = 'No se pudo eliminar el cliente. Inténtalo de nuevo.';
					await update();
				} else {
					pendingDelete = null;
					await update();
				}
			};
		}}
	>
		<input type="hidden" name="customerId" value={pendingDelete?.customer.id ?? ''} />
	</form>

	<ConfirmDialog
		open={pendingDelete !== null}
		title={`¿Eliminar a ${pendingDelete?.customer.name ?? 'este cliente'}?`}
		description={deleteDescription}
		confirmLabel="Sí, eliminar"
		confirmForm="delete-customer-form"
		busy={deleting}
		error={deleteError ?? form?.error ?? null}
		oncancel={() => {
			if (deleting) return;
			pendingDelete = null;
			deleteError = null;
		}}
	/>
</main>
