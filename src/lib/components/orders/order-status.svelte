<script lang="ts">
	import StatusBadge from '#lib/components/data/status-badge.svelte';
	import { ORDER_STATUS_LABEL, ORDER_STATUS_VARIANT } from './labels.js';
	import type { OrderStatus } from '#lib/domain/orders/order.js';

	let { status }: { status: OrderStatus } = $props();
</script>

<StatusBadge value={ORDER_STATUS_LABEL[status]} variant={ORDER_STATUS_VARIANT[status]} />
