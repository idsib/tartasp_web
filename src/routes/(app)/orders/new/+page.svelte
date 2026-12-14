<script lang="ts">
	import { resolve } from '$app/paths';
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import CustomerManager from '#lib/components/orders/customer-manager.svelte';
	import OrderForm from '#lib/components/orders/order-form.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Nuevo pedido · Tartas Paola</title>
</svelte:head>

<TopBar title="Nuevo pedido" subtitle="Pedidos" back={resolve('orders')} />

<main class="mx-auto max-w-2xl px-4 py-4 pb-24">
	<OrderForm action="?/create" submitLabel="Registrar pedido" formError={form?.error ?? null} />
	<CustomerManager canWrite={data.user.permissions.includes('orders.write')} />
</main>
