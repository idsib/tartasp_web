<script lang="ts">
	let {
		value,
		variant = 'neutral'
	}: {
		value: string;
		variant?: 'neutral' | 'ok' | 'warn' | 'danger' | 'info';
	} = $props();

	const classes: Record<string, string> = {
		neutral: 'bg-chocolate-100 text-chocolate-800',
		ok: 'bg-status-ok/15 text-status-ok',
		warn: 'bg-status-warn/15 text-status-warn',
		danger: 'bg-status-danger/15 text-status-danger',
		info: 'bg-status-info/15 text-status-info'
	};
</script>

<span
	class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium {classes[variant]}"
>
	{value}
</span>
