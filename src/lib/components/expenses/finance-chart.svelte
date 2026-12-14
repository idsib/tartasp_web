<script lang="ts">
	import type { MonthlyFinanceSummary } from '#lib/domain/expenses/expense.js';
	import { formatMoney } from '#lib/core/money.js';

	/**
	 * Annual grouped bar chart of revenue (orders), expenses, and profit.
	 *
	 * Built with plain SVG so it stays zero-dependency, works offline, and
	 * supports both positive and negative profit bars around a shared zero line.
	 */
	let {
		months,
		selectedMonth,
		year,
		onSelectMonth
	}: {
		months: readonly MonthlyFinanceSummary[];
		selectedMonth: number;
		year: number;
		onSelectMonth: (month: number) => void;
	} = $props();

	const MONTH_SHORT = [
		'Ene',
		'Feb',
		'Mar',
		'Abr',
		'May',
		'Jun',
		'Jul',
		'Ago',
		'Sep',
		'Oct',
		'Nov',
		'Dic'
	] as const;

	const SVG_WIDTH = 640;
	const SVG_HEIGHT = 220;
	const PAD_LEFT = 56;
	const PAD_RIGHT = 12;
	const PAD_TOP = 16;
	const PAD_BOTTOM = 28;
	const PLOT_WIDTH = SVG_WIDTH - PAD_LEFT - PAD_RIGHT;
	const PLOT_HEIGHT = SVG_HEIGHT - PAD_TOP - PAD_BOTTOM;

	const hasAnyData = $derived(
		months.some((m) => m.totalSold > 0 || m.totalCollected > 0 || m.totalSpent > 0)
	);

	const bounds = $derived.by(() => {
		let maxVal = 0;
		let minVal = 0;
		for (const m of months) {
			maxVal = Math.max(maxVal, m.totalCollected, m.totalSpent, m.profit);
			minVal = Math.min(minVal, m.profit);
		}
		if (maxVal === 0 && minVal === 0) maxVal = 10000; // 100 € fallback scale
		const span = maxVal - minVal || 1;
		return { maxVal, minVal, span };
	});

	function yForValue(cents: number): number {
		const ratio = (bounds.maxVal - cents) / bounds.span;
		return PAD_TOP + ratio * PLOT_HEIGHT;
	}

	const zeroY = $derived(yForValue(0));

	function barGeometry(cents: number): { y: number; height: number } {
		const yVal = yForValue(cents);
		if (cents >= 0) {
			return { y: yVal, height: Math.max(cents > 0 ? 2 : 0, zeroY - yVal) };
		}
		return { y: zeroY, height: Math.max(2, yVal - zeroY) };
	}

	function compactEuro(cents: number): string {
		const euros = Math.round(cents / 100);
		return `${euros} €`;
	}

	const selectedSummary = $derived(months[selectedMonth - 1] ?? null);
</script>

<div>
	<div class="mb-3 flex flex-wrap items-center justify-between gap-2">
		<div>
			<h2 class="text-sm font-semibold text-chocolate-900">
				Cobrado, gastos y beneficios ({year})
			</h2>
			{#if selectedSummary}
				<p class="mt-0.5 text-xs text-chocolate-500">
					{MONTH_SHORT[selectedMonth - 1]}:
					<span class="font-medium text-brand-600 dark:text-brand-300">
						{formatMoney(selectedSummary.totalCollected)}
					</span>
					·
					<span class="font-medium text-status-danger">
						{formatMoney(selectedSummary.totalSpent)}
					</span>
					·
					<span
						class="font-semibold {selectedSummary.profit >= 0
							? 'text-status-ok'
							: 'text-status-danger'}"
					>
						{formatMoney(selectedSummary.profit)}
					</span>
				</p>
			{/if}
		</div>

		<ul class="flex items-center gap-3 text-[11px] font-medium text-chocolate-600">
			<li class="flex items-center gap-1.5">
				<span class="size-2.5 rounded-xs bg-brand-500" aria-hidden="true"></span>
				<span>Cobrado</span>
			</li>
			<li class="flex items-center gap-1.5">
				<span class="size-2.5 rounded-xs bg-status-danger" aria-hidden="true"></span>
				<span>Gastos</span>
			</li>
			<li class="flex items-center gap-1.5">
				<span class="size-2.5 rounded-xs bg-status-ok" aria-hidden="true"></span>
				<span>Beneficio</span>
			</li>
		</ul>
	</div>

	{#if !hasAnyData}
		<p class="py-10 text-center text-sm text-chocolate-500">
			Sin pedidos ni gastos registrados en {year}.
		</p>
	{:else}
		<div class="w-full overflow-x-auto">
			<svg
				viewBox="0 0 {SVG_WIDTH} {SVG_HEIGHT}"
				class="h-auto w-full min-w-[460px] select-none"
				role="img"
				aria-label="Gráfico mensual de cobros, gastos y beneficios para {year}"
			>
				<!-- Reference gridlines: max, zero, and min (when negative exists) -->
				<line
					x1={PAD_LEFT}
					y1={PAD_TOP}
					x2={SVG_WIDTH - PAD_RIGHT}
					y2={PAD_TOP}
					stroke="currentColor"
					stroke-opacity="0.09"
					stroke-dasharray="3 3"
				/>
				<text
					x={PAD_LEFT - 6}
					y={PAD_TOP + 4}
					text-anchor="end"
					class="fill-chocolate-400 text-[11px] tabular-nums"
				>
					{compactEuro(bounds.maxVal)}
				</text>

				<line
					x1={PAD_LEFT}
					y1={zeroY}
					x2={SVG_WIDTH - PAD_RIGHT}
					y2={zeroY}
					stroke="currentColor"
					stroke-opacity="0.22"
				/>
				<text
					x={PAD_LEFT - 6}
					y={zeroY + 3}
					text-anchor="end"
					class="fill-chocolate-500 text-[11px] font-medium tabular-nums"
				>
					0 €
				</text>

				{#if bounds.minVal < 0}
					{@const minY = PAD_TOP + PLOT_HEIGHT}
					<line
						x1={PAD_LEFT}
						y1={minY}
						x2={SVG_WIDTH - PAD_RIGHT}
						y2={minY}
						stroke="currentColor"
						stroke-opacity="0.09"
						stroke-dasharray="3 3"
					/>
					<text
						x={PAD_LEFT - 6}
						y={minY + 3}
						text-anchor="end"
						class="fill-status-danger text-[11px] tabular-nums"
					>
						{compactEuro(bounds.minVal)}
					</text>
				{/if}

				{#each months as item, index (item.month)}
					{@const colWidth = PLOT_WIDTH / 12}
					{@const colX = PAD_LEFT + index * colWidth}
					{@const barWidth = Math.min(10, Math.floor((colWidth - 10) / 3))}
					{@const groupWidth = barWidth * 3 + 4}
					{@const startX = colX + (colWidth - groupWidth) / 2}
					{@const isSelected = item.month === selectedMonth}
					{@const collectedRect = barGeometry(item.totalCollected)}
					{@const spentRect = barGeometry(item.totalSpent)}
					{@const profitRect = barGeometry(item.profit)}

					<g
						role="button"
						tabindex="0"
						aria-label="{MONTH_SHORT[index]} {year}: cobrado {formatMoney(
							item.totalCollected
						)}, gastado {formatMoney(item.totalSpent)}, beneficio {formatMoney(item.profit)}"
						class="cursor-pointer outline-none"
						onclick={() => onSelectMonth(item.month)}
						onkeydown={(event) => {
							if (event.key === 'Enter' || event.key === ' ') {
								event.preventDefault();
								onSelectMonth(item.month);
							}
						}}
					>
						{#if isSelected}
							<rect
								x={colX + 2}
								y={PAD_TOP - 4}
								width={colWidth - 4}
								height={PLOT_HEIGHT + 8}
								rx="8"
								class="fill-brand-500/10 stroke-brand-500/35"
								stroke-width="1"
							/>
						{:else}
							<rect
								x={colX + 2}
								y={PAD_TOP - 4}
								width={colWidth - 4}
								height={PLOT_HEIGHT + 8}
								rx="8"
								fill="transparent"
							/>
						{/if}

						<!-- Cobrado -->
						<rect
							x={startX}
							y={collectedRect.y}
							width={barWidth}
							height={collectedRect.height}
							rx="2.5"
							class="fill-brand-500"
						/>
						<!-- Gastos -->
						<rect
							x={startX + barWidth + 2}
							y={spentRect.y}
							width={barWidth}
							height={spentRect.height}
							rx="2.5"
							class="fill-status-danger"
						/>
						<!-- Beneficio -->
						<rect
							x={startX + (barWidth + 2) * 2}
							y={profitRect.y}
							width={barWidth}
							height={profitRect.height}
							rx="2.5"
							class={item.profit >= 0 ? 'fill-status-ok' : 'fill-status-warn'}
						/>

						<text
							x={colX + colWidth / 2}
							y={SVG_HEIGHT - 8}
							text-anchor="middle"
							class="text-[11px] {isSelected
								? 'fill-brand-700 font-bold dark:fill-brand-300'
								: 'fill-chocolate-500 font-medium'}"
						>
							{MONTH_SHORT[index]}
						</text>
					</g>
				{/each}
			</svg>
		</div>
	{/if}
</div>
