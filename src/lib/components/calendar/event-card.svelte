<script lang="ts">
	import { resolve } from '$app/paths';
	import Icon from '#lib/components/ui/icon.svelte';
	import StatusBadge from '#lib/components/data/status-badge.svelte';
	import OrderStatus from '#lib/components/orders/order-status.svelte';
	import { formatMoney } from '#lib/core/money.js';
	import type { CalendarEvent } from '#lib/domain/calendar/calendar.js';

	let { event }: { event: CalendarEvent } = $props();
</script>

{#if event.kind === 'delivery'}
	<a
		href={resolve('/(app)/orders/[id]', { id: event.orderId })}
		class="surface-card surface-card-interactive flex items-start gap-3 p-3.5"
	>
		<span
			class="mt-0.5 h-10 w-1 shrink-0 rounded-full {event.urgency === 'late'
				? 'bg-status-danger'
				: event.status === 'delivered'
					? 'bg-status-ok'
					: 'bg-brand-500'}"
			aria-hidden="true"
		></span>

		<div class="min-w-0 flex-1">
			<div class="flex flex-wrap items-center gap-1.5">
				<span class="font-mono text-xs text-chocolate-500">{event.code}</span>
				<OrderStatus status={event.status} />
				{#if event.urgency === 'late'}
					<StatusBadge value="Atrasado" variant="danger" />
				{/if}
			</div>
			<p class="mt-1 truncate text-sm font-semibold text-chocolate-900">{event.title}</p>
			<p class="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-chocolate-500">
				<span class="truncate">{event.subtitle}</span>
				{#if event.slotLabel}
					<span class="inline-flex items-center gap-1 text-brand-600 dark:text-brand-300">
						<Icon name="clock" class="size-3" />
						{event.slotLabel}
					</span>
				{/if}
			</p>
		</div>

		<div class="shrink-0 text-right">
			<p class="text-sm font-semibold text-chocolate-900 tabular-nums">
				{formatMoney(event.total)}
			</p>
			<p class="text-xs tabular-nums {event.pending > 0 ? 'text-status-warn' : 'text-status-ok'}">
				{event.pending > 0 ? `Falta ${formatMoney(event.pending)}` : 'Cobrado'}
			</p>
		</div>
	</a>
{:else if event.kind === 'prep'}
	{#if event.orderId}
		<a
			href={resolve('/(app)/orders/[id]', { id: event.orderId })}
			class="surface-card surface-card-interactive flex items-start gap-3 p-3.5"
		>
			<span
				class="flex size-9 shrink-0 items-center justify-center rounded-xl bg-strawberry-500/12 text-strawberry-600 dark:bg-strawberry-400/15 dark:text-strawberry-300"
				aria-hidden="true"
			>
				<Icon name="kitchen" class="size-4.5" />
			</span>

			<div class="min-w-0 flex-1">
				<div class="flex flex-wrap items-center gap-1.5">
					<StatusBadge value={event.statusLabel} variant={event.isOverdue ? 'danger' : 'info'} />
					{#if event.slotLabel}
						<span class="text-xs text-chocolate-500">Entrega {event.slotLabel}</span>
					{/if}
				</div>
				<p class="mt-1 truncate text-sm font-semibold text-chocolate-900">{event.title}</p>
				<p class="mt-0.5 truncate text-xs text-chocolate-500">{event.subtitle}</p>
			</div>
		</a>
	{:else}
		<div class="surface-card flex items-start gap-3 p-3.5">
			<span
				class="flex size-9 shrink-0 items-center justify-center rounded-xl bg-strawberry-500/12 text-strawberry-600 dark:bg-strawberry-400/15 dark:text-strawberry-300"
				aria-hidden="true"
			>
				<Icon name="kitchen" class="size-4.5" />
			</span>

			<div class="min-w-0 flex-1">
				<StatusBadge value={event.statusLabel} variant={event.isOverdue ? 'danger' : 'info'} />
				<p class="mt-1 truncate text-sm font-semibold text-chocolate-900">{event.title}</p>
				<p class="mt-0.5 truncate text-xs text-chocolate-500">{event.subtitle}</p>
			</div>
		</div>
	{/if}
{:else}
	<a
		href={resolve('/(app)/inventory/[id]', { id: event.ingredientId })}
		class="surface-card surface-card-interactive flex items-start gap-3 p-3.5"
	>
		<span
			class="flex size-9 shrink-0 items-center justify-center rounded-xl {event.severity ===
			'critical'
				? 'bg-status-danger/14 text-status-danger'
				: 'bg-status-warn/14 text-status-warn'}"
			aria-hidden="true"
		>
			<Icon name="stock-alert" class="size-4.5" />
		</span>

		<div class="min-w-0 flex-1">
			<div class="flex items-center gap-1.5">
				<StatusBadge
					value={event.severity === 'critical' ? 'Sin stock' : 'Stock bajo'}
					variant={event.severity === 'critical' ? 'danger' : 'warn'}
				/>
			</div>
			<p class="mt-1 truncate text-sm font-semibold text-chocolate-900">{event.title}</p>
			<p class="mt-0.5 truncate text-xs text-chocolate-500">{event.subtitle}</p>
		</div>
	</a>
{/if}
