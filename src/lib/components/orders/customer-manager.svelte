<script lang="ts">
	import { enhance } from '$app/forms';
	import Button from '#lib/components/ui/button.svelte';
	import ConfirmDialog from '#lib/components/ui/confirm-dialog.svelte';
	import Icon from '#lib/components/ui/icon.svelte';
	import { watchCustomersOverview, type CustomerOverview } from '#lib/client/orders/repository.js';
	import { sync } from '#lib/stores/sync.svelte.js';

	/**
	 * Customer management, folded into the new-order screen.
	 *
	 * Customers are created by registering an order; this list only retires the
	 * ones that no longer order. Deleting is a soft delete and is applied over
	 * the sync engine, so the form being written above is never reloaded.
	 */

	let { canWrite }: { canWrite: boolean } = $props();

	let customers = $state<CustomerOverview[]>([]);
	let loaded = $state(false);
	let pendingDelete = $state<CustomerOverview | null>(null);
	let deleting = $state(false);
	let deleteError = $state<string | null>(null);
	let deletedName = $state<string | null>(null);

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

	function orderCountLabel(count: number): string {
		if (count === 0) return 'Sin pedidos';
		return count === 1 ? '1 pedido' : `${count} pedidos`;
	}
</script>

<details id="clientes" class="surface-card mt-4 p-4">
	<summary
		class="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-chocolate-900"
	>
		Clientes
		<span class="font-normal text-chocolate-500">
			· {customers.length === 1 ? '1 cliente' : `${customers.length} clientes`}
		</span>
	</summary>
	<p class="mt-1 text-xs text-chocolate-500">
		Los clientes se crean al registrar un pedido. Aquí puedes retirar los que ya no piden.
	</p>

	{#if deletedName}
		<div
			class="mt-3 flex items-center justify-between gap-3 rounded-xl bg-chocolate-100 px-3.5 py-2.5 text-sm text-chocolate-700 dark:bg-cream-200"
			role="status"
		>
			<p>Cliente <strong class="font-semibold">{deletedName}</strong> eliminado.</p>
			<button
				type="button"
				class="inline-flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-chocolate-200 dark:hover:bg-white/10"
				onclick={() => (deletedName = null)}
				aria-label="Cerrar"
			>
				<Icon name="close" class="size-4" />
			</button>
		</div>
	{/if}

	{#if !loaded}
		<p class="mt-3 text-sm text-chocolate-500">Cargando clientes…</p>
	{:else if customers.length === 0}
		<p class="mt-3 text-sm text-chocolate-500">No hay clientes todavía.</p>
	{:else}
		<ul class="mt-3 flex flex-col gap-2">
			{#each customers as entry (entry.customer.id)}
				<li
					class="flex items-center justify-between gap-3 rounded-xl border border-cream-300/80 p-3 dark:border-white/10"
				>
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
				if (result.type === 'success') {
					// The server already removed it; refresh the cache in place so
					// the order draft above survives.
					await sync.sync();
					const name = result.data?.deleted;
					if (typeof name === 'string') deletedName = name;
					pendingDelete = null;
					deleting = false;
					return;
				}
				deleting = false;
				if (result.type === 'failure') {
					const message = result.data?.error;
					deleteError =
						typeof message === 'string'
							? message
							: 'No se pudo eliminar el cliente. Inténtalo de nuevo.';
					return;
				}
				if (result.type === 'error') {
					deleteError = 'No se pudo eliminar el cliente. Inténtalo de nuevo.';
					return;
				}
				await update();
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
		error={deleteError}
		oncancel={() => {
			if (deleting) return;
			pendingDelete = null;
			deleteError = null;
		}}
	/>
</details>
