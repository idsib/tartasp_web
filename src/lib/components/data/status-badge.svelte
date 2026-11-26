<script lang="ts">
	let {
		value,
		variant = 'neutral'
	}: {
		value: string;
		variant?: 'neutral' | 'ok' | 'warn' | 'danger' | 'info';
	} = $props();

	const classes: Record<string, string> = {
		neutral:
			'bg-chocolate-100 text-chocolate-800 ring-chocolate-300/60 dark:bg-cream-200 dark:text-chocolate-800 dark:ring-white/10',
		ok: 'bg-status-ok/14 text-status-ok ring-status-ok/25',
		warn: 'bg-status-warn/14 text-status-warn ring-status-warn/25',
		danger: 'bg-status-danger/14 text-status-danger ring-status-danger/25',
		info: 'bg-status-info/14 text-status-info ring-status-info/25'
	};
</script>

<span
	class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset {classes[
		variant
	]}"
>
	{value}
</span>
