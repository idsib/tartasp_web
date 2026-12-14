<script lang="ts">
	import { resolve } from '$app/paths';
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import InvoiceForm from '#lib/components/invoices/invoice-form.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Nueva factura · Tartas Paola</title>
</svelte:head>

<TopBar title="Nueva factura" subtitle="Facturas" back={resolve('invoices')} />

<main class="mx-auto max-w-6xl px-4 py-4 pb-24">
	<InvoiceForm canWrite={data.user.permissions.includes('orders.write')} />
</main>
