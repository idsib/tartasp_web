<script lang="ts">
	import StatusBadge from '#lib/components/data/status-badge.svelte';

	let { paid }: { paid: boolean } = $props();
</script>

<StatusBadge value={paid ? 'Cobrado' : 'No cobrado'} variant={paid ? 'ok' : 'warn'} />
