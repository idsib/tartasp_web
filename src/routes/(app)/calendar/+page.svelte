<script lang="ts">
	import { resolve } from '$app/paths';
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import EmptyState from '#lib/components/data/empty-state.svelte';
	import EventCard from '#lib/components/calendar/event-card.svelte';
	import Icon from '#lib/components/ui/icon.svelte';
	import { watchCalendar, type CalendarSnapshot } from '#lib/client/calendar/repository.js';
	import { sync } from '#lib/stores/sync.svelte.js';
	import { formatDateLabel, fromIsoDate, relativeDayLabel, today } from '#lib/core/dates.js';
	import {
		monthGridDays,
		shiftAnchor,
		weekDays,
		type CalendarEvent,
		type CalendarEventKind,
		type CalendarView
	} from '#lib/domain/calendar/calendar.js';

	/**
	 * Google Calendar-style schedule synchronized with Dexie orders,
	 * production tasks, and inventory stock alerts.
	 */

	type FilterKind = 'all' | CalendarEventKind;

	const WEEKDAY_SHORT = ['L', 'M', 'X', 'J', 'V', 'S', 'D'] as const;
	const WEEKDAY_NAMES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;
	const START_HOUR = 7;
	const END_HOUR = 21;
	const HOURS = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, i) => START_HOUR + i);
	const HOUR_HEIGHT_PX = 48;

	let snapshot = $state<CalendarSnapshot | null>(null);
	let loaded = $state(false);
	let view = $state<CalendarView>('month');
	let anchorDate = $state(today());
	let selectedDate = $state(today());
	let activeFilter = $state<FilterKind>('all');

	const reference = today();

	$effect(() => {
		const subscription = watchCalendar().subscribe({
			next: (value) => {
				snapshot = value;
				loaded = true;
			},
			error: (error) => {
				console.error('No se pudo leer el calendario', error);
				loaded = true;
			}
		});

		void sync.sync();
		return () => subscription.unsubscribe();
	});

	const currentTimeDecimal = $derived.by(() => {
		const now = new Date();
		return now.getHours() + now.getMinutes() / 60;
	});

	const periodTitle = $derived.by(() => {
		if (view === 'month') {
			return new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(
				fromIsoDate(anchorDate)
			);
		}
		if (view === 'day') {
			return new Intl.DateTimeFormat('es-ES', {
				weekday: 'short',
				day: 'numeric',
				month: 'long'
			}).format(fromIsoDate(anchorDate));
		}
		const days = weekDays(anchorDate);
		const first = fromIsoDate(days[0] ?? anchorDate);
		const last = fromIsoDate(days[6] ?? anchorDate);
		const sameMonth = first.getMonth() === last.getMonth();
		if (sameMonth) {
			const month = new Intl.DateTimeFormat('es-ES', { month: 'short', year: 'numeric' }).format(
				last
			);
			return `${first.getDate()} – ${last.getDate()} ${month}`;
		}
		const startLabel = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' }).format(
			first
		);
		const endLabel = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' }).format(
			last
		);
		return `${startLabel} – ${endLabel}`;
	});

	const monthCells = $derived(monthGridDays(anchorDate));
	const activeMonthNumber = $derived(fromIsoDate(anchorDate).getMonth());
	const currentWeek = $derived(weekDays(anchorDate));

	function filterEvents(events: readonly CalendarEvent[]): CalendarEvent[] {
		if (activeFilter === 'all') return [...events];
		return events.filter((event) => event.kind === activeFilter);
	}

	function eventsForDate(iso: string): CalendarEvent[] {
		return filterEvents(snapshot?.byDate.get(iso) ?? []);
	}

	const selectedAgenda = $derived(eventsForDate(selectedDate));

	function stepPeriod(direction: -1 | 1) {
		anchorDate = shiftAnchor(anchorDate, view, direction);
		if (view === 'day') selectedDate = anchorDate;
	}

	function jumpToday() {
		anchorDate = reference;
		selectedDate = reference;
	}

	function selectDay(iso: string) {
		selectedDate = iso;
		if (view === 'day') anchorDate = iso;
	}

	function openDayView(iso: string) {
		selectedDate = iso;
		anchorDate = iso;
		view = 'day';
	}

	function chipTone(event: CalendarEvent): string {
		if (event.kind === 'stock_alert') {
			return event.severity === 'critical'
				? 'bg-status-danger/16 text-status-danger'
				: 'bg-status-warn/18 text-status-warn';
		}
		if (event.kind === 'prep') {
			return event.isOverdue
				? 'bg-status-danger/16 text-status-danger'
				: 'bg-strawberry-500/15 text-strawberry-600 dark:bg-strawberry-400/18 dark:text-strawberry-300';
		}
		if (event.urgency === 'late') return 'bg-status-danger/16 text-status-danger';
		if (event.status === 'delivered') return 'bg-status-ok/16 text-status-ok';
		return 'bg-brand-500/15 text-brand-700 dark:bg-brand-400/18 dark:text-brand-300';
	}

	function dotTone(event: CalendarEvent): string {
		if (event.kind === 'stock_alert') {
			return event.severity === 'critical' ? 'bg-status-danger' : 'bg-status-warn';
		}
		if (event.kind === 'prep') {
			return event.isOverdue ? 'bg-status-danger' : 'bg-strawberry-500';
		}
		if (event.urgency === 'late') return 'bg-status-danger';
		if (event.status === 'delivered') return 'bg-status-ok';
		return 'bg-brand-500';
	}

	function slotTopPx(startHour: number): number {
		const clamped = Math.max(START_HOUR, Math.min(END_HOUR, startHour));
		return (clamped - START_HOUR) * HOUR_HEIGHT_PX;
	}

	function slotHeightPx(startHour: number, endHour: number): number {
		const clampedStart = Math.max(START_HOUR, Math.min(END_HOUR, startHour));
		const clampedEnd = Math.max(clampedStart + 0.75, Math.min(END_HOUR + 1, endHour));
		return Math.max(32, (clampedEnd - clampedStart) * HOUR_HEIGHT_PX);
	}
</script>

<svelte:head>
	<title>Calendario · Tartas Paola</title>
</svelte:head>

<TopBar title="Calendario" />

<main class="mx-auto max-w-3xl px-4 py-4 pb-28">
	<!-- Toolbar estilo Google Calendar --------------------------------------- -->
	<section class="mb-3 flex flex-col gap-2.5" aria-label="Controles del calendario">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<div class="flex items-center gap-1.5">
				<button
					type="button"
					onclick={() => stepPeriod(-1)}
					aria-label="Periodo anterior"
					class="inline-flex size-9 items-center justify-center rounded-xl border border-cream-300/80 bg-white/80 text-chocolate-700 transition-colors hover:bg-cream-100 active:scale-95 dark:border-white/10 dark:bg-cream-100 dark:hover:bg-cream-200"
				>
					<Icon name="chevron-left" class="size-4" />
				</button>
				<button
					type="button"
					onclick={jumpToday}
					class="inline-flex h-9 items-center justify-center rounded-xl border border-cream-300/80 bg-white/80 px-3 text-xs font-semibold text-chocolate-800 transition-colors hover:border-brand-400 hover:text-brand-600 active:scale-95 dark:border-white/10 dark:bg-cream-100 dark:hover:text-brand-300"
				>
					Hoy
				</button>
				<button
					type="button"
					onclick={() => stepPeriod(1)}
					aria-label="Periodo siguiente"
					class="inline-flex size-9 items-center justify-center rounded-xl border border-cream-300/80 bg-white/80 text-chocolate-700 transition-colors hover:bg-cream-100 active:scale-95 dark:border-white/10 dark:bg-cream-100 dark:hover:bg-cream-200"
				>
					<Icon name="chevron-right" class="size-4" />
				</button>

				<h2 class="ml-1 text-base font-bold tracking-tight text-chocolate-900 capitalize">
					{periodTitle}
				</h2>
			</div>

			<div
				class="grid grid-cols-3 gap-0.5 rounded-xl bg-cream-100 p-1 ring-1 ring-cream-300/70 dark:bg-cream-200/70 dark:ring-white/8"
				role="group"
				aria-label="Vista del calendario"
			>
				{#each [{ id: 'month', label: 'Mes' }, { id: 'week', label: 'Semana' }, { id: 'day', label: 'Día' }] as option (option.id)}
					<button
						type="button"
						aria-pressed={view === option.id}
						onclick={() => {
							view = option.id as CalendarView;
							anchorDate = selectedDate;
						}}
						class="h-8 rounded-lg px-3 text-xs font-semibold transition-all duration-[--duration-fast]
						       {view === option.id
							? 'bg-brand-600 text-white shadow-xs dark:bg-brand-500'
							: 'text-chocolate-600 hover:text-chocolate-900 dark:text-chocolate-600 dark:hover:text-chocolate-900'}"
					>
						{option.label}
					</button>
				{/each}
			</div>
		</div>

		<!-- Filtros rápidos sincronizados ------------------------------------- -->
		<div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar eventos">
			{#each [{ id: 'all', label: 'Todo', count: snapshot?.events.length ?? 0 }, { id: 'delivery', label: 'Entregas', count: snapshot?.counts.deliveries ?? 0 }, { id: 'prep', label: 'Preparación', count: snapshot?.counts.prep ?? 0 }, { id: 'stock_alert', label: 'Stock bajo', count: snapshot?.counts.stockAlerts ?? 0 }] as chip (chip.id)}
				<button
					type="button"
					aria-pressed={activeFilter === chip.id}
					onclick={() => (activeFilter = chip.id as FilterKind)}
					class="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium ring-1 transition-all ring-inset
					       {activeFilter === chip.id
						? 'bg-brand-600 text-white ring-brand-600 dark:bg-brand-500 dark:ring-brand-500'
						: 'bg-white/75 text-chocolate-700 ring-cream-300/80 hover:bg-cream-100 dark:bg-cream-100 dark:ring-white/10 dark:hover:bg-cream-200'}"
				>
					<span>{chip.label}</span>
					<span
						class="py-0.2 rounded-full px-1.5 text-[10px] tabular-nums {activeFilter === chip.id
							? 'bg-white/20 text-white'
							: 'bg-cream-200/80 text-chocolate-600 dark:bg-cream-200'}"
					>
						{chip.count}
					</span>
				</button>
			{/each}
		</div>
	</section>

	{#if !loaded}
		<p class="py-12 text-center text-sm text-chocolate-500">Cargando calendario…</p>
	{:else if view === 'month'}
		<!-- VISTA MENSUAL ----------------------------------------------------- -->
		<section class="surface-card overflow-hidden" aria-label="Vista mensual">
			<div
				class="grid grid-cols-7 border-b border-cream-300/70 bg-cream-100/60 dark:border-white/8 dark:bg-cream-200/40"
			>
				{#each WEEKDAY_SHORT as dayName (dayName)}
					<div class="py-2 text-center text-[11px] font-semibold tracking-wider text-chocolate-500">
						{dayName}
					</div>
				{/each}
			</div>

			<div class="grid grid-cols-7 divide-x divide-y divide-cream-200/80 dark:divide-white/6">
				{#each monthCells as cellDate (cellDate)}
					{@const dateObj = fromIsoDate(cellDate)}
					{@const inMonth = dateObj.getMonth() === activeMonthNumber}
					{@const isToday = cellDate === reference}
					{@const isSelected = cellDate === selectedDate}
					{@const dayEvents = eventsForDate(cellDate)}

					<button
						type="button"
						onclick={() => selectDay(cellDate)}
						ondblclick={() => openDayView(cellDate)}
						aria-label={`Día ${formatDateLabel(cellDate)}, ${dayEvents.length} eventos`}
						class="flex min-h-[72px] flex-col items-stretch p-1 text-left transition-colors sm:min-h-[92px] sm:p-1.5
						       {isSelected
							? 'bg-brand-500/8 ring-2 ring-brand-500/70 ring-inset dark:bg-brand-400/10'
							: 'hover:bg-cream-50 dark:hover:bg-white/4'}
						       {inMonth ? '' : 'opacity-45'}"
					>
						<div class="flex items-center justify-between">
							<span
								class="inline-flex size-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums
								       {isToday
									? 'bg-brand-600 text-white shadow-xs dark:bg-brand-500'
									: isSelected
										? 'text-brand-700 dark:text-brand-300'
										: 'text-chocolate-800'}"
							>
								{dateObj.getDate()}
							</span>
							{#if dayEvents.length > 0}
								<span class="text-[10px] font-medium text-chocolate-400 sm:hidden">
									{dayEvents.length}
								</span>
							{/if}
						</div>

						<!-- Móvil: puntos de color; Tablet/Desktop: píldoras legibles -->
						{#if dayEvents.length > 0}
							<div class="mt-1 flex flex-wrap gap-1 sm:hidden">
								{#each dayEvents.slice(0, 4) as event (event.id)}
									<span class="size-1.5 rounded-full {dotTone(event)}" aria-hidden="true"></span>
								{/each}
							</div>

							<div class="mt-1 hidden flex-col gap-0.5 sm:flex">
								{#each dayEvents.slice(0, 2) as event (event.id)}
									<span
										class="truncate rounded px-1 py-0.5 text-[10px] leading-tight font-medium {chipTone(
											event
										)}"
									>
										{event.title}
									</span>
								{/each}
								{#if dayEvents.length > 2}
									<span class="px-1 text-[10px] font-medium text-chocolate-500">
										+{dayEvents.length - 2} más
									</span>
								{/if}
							</div>
						{/if}
					</button>
				{/each}
			</div>
		</section>

		<!-- Agenda del día seleccionado --------------------------------------- -->
		<section class="mt-5" aria-label="Agenda del día seleccionado">
			<div class="mb-3 flex items-center justify-between gap-2">
				<div>
					<h3 class="text-sm font-bold text-chocolate-900 capitalize">
						{formatDateLabel(selectedDate)}
						<span class="font-normal text-chocolate-500">
							· {relativeDayLabel(selectedDate, reference)}
						</span>
					</h3>
				</div>
				<div class="flex items-center gap-2">
					<button
						type="button"
						onclick={() => openDayView(selectedDate)}
						class="text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-brand-300"
					>
						Ver horario
					</button>
					<a
						href={resolve('orders/new')}
						class="inline-flex h-8 items-center gap-1 rounded-lg bg-brand-600 px-2.5 text-xs font-medium text-white hover:bg-brand-700 dark:bg-brand-600 dark:hover:bg-brand-500"
					>
						<Icon name="plus" class="size-3.5" />
						<span>Pedido</span>
					</a>
				</div>
			</div>

			{#if selectedAgenda.length === 0}
				<EmptyState description="No hay entregas, preparaciones ni alertas para este día.">
					Día despejado
				</EmptyState>
			{:else}
				<ul class="flex flex-col gap-2">
					{#each selectedAgenda as event (event.id)}
						<li>
							<EventCard {event} />
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{:else if view === 'week'}
		<!-- VISTA SEMANAL (Google Calendar Time Grid) ------------------------- -->
		<section class="surface-card overflow-hidden" aria-label="Vista semanal">
			<div class="overflow-x-auto">
				<div class="min-w-[540px]">
					<!-- Cabecera de 7 días -->
					<div
						class="grid grid-cols-[3rem_repeat(7,minmax(0,1fr))] border-b border-cream-300/70 bg-cream-100/60 dark:border-white/8 dark:bg-cream-200/40"
					>
						<div class="py-2"></div>
						{#each currentWeek as dayIso, index (dayIso)}
							{@const dateNum = fromIsoDate(dayIso).getDate()}
							{@const isToday = dayIso === reference}
							<button
								type="button"
								onclick={() => openDayView(dayIso)}
								class="flex flex-col items-center gap-0.5 py-2 transition-colors hover:bg-cream-200/50 dark:hover:bg-white/6"
							>
								<span class="text-[10px] font-semibold text-chocolate-500 uppercase">
									{WEEKDAY_NAMES[index]}
								</span>
								<span
									class="inline-flex size-7 items-center justify-center rounded-full text-xs font-bold tabular-nums
									       {isToday ? 'bg-brand-600 text-white dark:bg-brand-500' : 'text-chocolate-900'}"
								>
									{dateNum}
								</span>
							</button>
						{/each}
					</div>

					<!-- Fila "Todo el día / Sin franja" -->
					<div
						class="grid grid-cols-[3rem_repeat(7,minmax(0,1fr))] border-b border-cream-300/80 bg-cream-50/60 dark:border-white/8 dark:bg-cream-100/60"
					>
						<div
							class="flex items-center justify-center p-1 text-[10px] font-medium text-chocolate-400"
						>
							Día
						</div>
						{#each currentWeek as dayIso (dayIso)}
							{@const allDay = eventsForDate(dayIso).filter((e) => e.slot === null)}
							<div
								class="flex min-h-[42px] flex-col gap-1 border-l border-cream-200/80 p-1 dark:border-white/6"
							>
								{#each allDay.slice(0, 3) as event (event.id)}
									{#if event.kind === 'delivery'}
										<a
											href={resolve('/(app)/orders/[id]', { id: event.orderId })}
											class="truncate rounded px-1.5 py-0.5 text-[10px] font-medium {chipTone(
												event
											)}"
											title={event.title}
										>
											{event.title}
										</a>
									{:else if event.kind === 'stock_alert'}
										<a
											href={resolve('/(app)/inventory/[id]', { id: event.ingredientId })}
											class="truncate rounded px-1.5 py-0.5 text-[10px] font-medium {chipTone(
												event
											)}"
											title={event.title}
										>
											{event.title}
										</a>
									{:else if event.orderId}
										<a
											href={resolve('/(app)/orders/[id]', { id: event.orderId })}
											class="truncate rounded px-1.5 py-0.5 text-[10px] font-medium {chipTone(
												event
											)}"
											title={event.title}
										>
											{event.title}
										</a>
									{:else}
										<span
											class="truncate rounded px-1.5 py-0.5 text-[10px] font-medium {chipTone(
												event
											)}"
										>
											{event.title}
										</span>
									{/if}
								{/each}
								{#if allDay.length > 3}
									<button
										type="button"
										onclick={() => openDayView(dayIso)}
										class="text-left text-[10px] font-medium text-chocolate-500"
									>
										+{allDay.length - 3}
									</button>
								{/if}
							</div>
						{/each}
					</div>

					<!-- Rejilla horaria (07:00 - 21:00) -->
					<div class="relative grid grid-cols-[3rem_repeat(7,minmax(0,1fr))]">
						<!-- Columna de horas -->
						<div class="select-none">
							{#each HOURS as hour (hour)}
								<div
									class="relative border-b border-cream-200/70 pr-1.5 text-right text-[10px] text-chocolate-400 tabular-nums dark:border-white/6"
									style="height: {HOUR_HEIGHT_PX}px"
								>
									<span class="relative -top-2">{String(hour).padStart(2, '0')}:00</span>
								</div>
							{/each}
						</div>

						<!-- Columnas por día -->
						{#each currentWeek as dayIso (dayIso)}
							{@const timedEvents = eventsForDate(dayIso).filter((e) => e.slot !== null)}
							{@const isToday = dayIso === reference}
							<div class="relative border-l border-cream-200/80 dark:border-white/6">
								{#each HOURS as hour (hour)}
									<div
										class="border-b border-cream-200/70 dark:border-white/6"
										style="height: {HOUR_HEIGHT_PX}px"
									></div>
								{/each}

								{#if isToday && currentTimeDecimal >= START_HOUR && currentTimeDecimal <= END_HOUR}
									<div
										class="pointer-events-none absolute inset-x-0 z-10 flex items-center"
										style="top: {slotTopPx(currentTimeDecimal)}px"
									>
										<span class="-ml-1 size-2 rounded-full bg-strawberry-500"></span>
										<div class="h-[1.5px] flex-1 bg-strawberry-500"></div>
									</div>
								{/if}

								{#each timedEvents as event (event.id)}
									{#if event.kind === 'delivery' && event.slot}
										<a
											href={resolve('/(app)/orders/[id]', { id: event.orderId })}
											class="absolute inset-x-0.5 z-10 overflow-hidden rounded-lg border border-brand-500/30 px-1.5 py-1 text-[10px] leading-tight shadow-xs transition-opacity hover:opacity-90 {chipTone(
												event
											)}"
											style="top: {slotTopPx(event.slot.startHour)}px; height: {slotHeightPx(
												event.slot.startHour,
												event.slot.endHour
											)}px"
										>
											<p class="truncate font-semibold">{event.title}</p>
											<p class="truncate opacity-80">{event.slotLabel}</p>
										</a>
									{/if}
								{/each}
							</div>
						{/each}
					</div>
				</div>
			</div>
		</section>
	{:else}
		<!-- VISTA DIARIA (Google Calendar Timeline) --------------------------- -->
		{@const dayEvents = eventsForDate(anchorDate)}
		{@const allDayEvents = dayEvents.filter((e) => e.slot === null)}
		{@const timedEvents = dayEvents.filter((e) => e.slot !== null)}
		{@const isToday = anchorDate === reference}

		<section class="flex flex-col gap-4" aria-label="Vista diaria">
			{#if allDayEvents.length > 0}
				<div>
					<h3 class="mb-2 text-xs font-semibold tracking-wider text-chocolate-500 uppercase">
						Todo el día · Preparación y alertas
					</h3>
					<ul class="flex flex-col gap-2">
						{#each allDayEvents as event (event.id)}
							<li>
								<EventCard {event} />
							</li>
						{/each}
					</ul>
				</div>
			{/if}

			<div class="surface-card overflow-hidden">
				<div
					class="flex items-center justify-between border-b border-cream-300/70 px-4 py-2.5 dark:border-white/8"
				>
					<span class="text-xs font-semibold tracking-wider text-chocolate-500 uppercase">
						Franja horaria ({timedEvents.length}
						{timedEvents.length === 1 ? 'entrega' : 'entregas'})
					</span>
					<a
						href={resolve('orders/new')}
						class="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-brand-300"
					>
						<Icon name="plus" class="size-3.5" />
						<span>Nuevo pedido</span>
					</a>
				</div>

				<div class="relative grid grid-cols-[3.5rem_1fr]">
					<div class="select-none">
						{#each HOURS as hour (hour)}
							<div
								class="border-b border-cream-200/70 pr-2 text-right text-[11px] text-chocolate-400 tabular-nums dark:border-white/6"
								style="height: {HOUR_HEIGHT_PX}px"
							>
								<span class="relative -top-2">{String(hour).padStart(2, '0')}:00</span>
							</div>
						{/each}
					</div>

					<div class="relative border-l border-cream-200/80 dark:border-white/6">
						{#each HOURS as hour (hour)}
							<div
								class="border-b border-cream-200/70 dark:border-white/6"
								style="height: {HOUR_HEIGHT_PX}px"
							></div>
						{/each}

						{#if isToday && currentTimeDecimal >= START_HOUR && currentTimeDecimal <= END_HOUR}
							<div
								class="pointer-events-none absolute inset-x-0 z-10 flex items-center"
								style="top: {slotTopPx(currentTimeDecimal)}px"
							>
								<span class="-ml-1.5 size-2.5 rounded-full bg-strawberry-500"></span>
								<div class="h-[2px] flex-1 bg-strawberry-500"></div>
							</div>
						{/if}

						{#each timedEvents as event (event.id)}
							{#if event.kind === 'delivery' && event.slot}
								<a
									href={resolve('/(app)/orders/[id]', { id: event.orderId })}
									class="absolute inset-x-2 z-10 flex flex-col justify-center overflow-hidden rounded-xl border border-brand-500/35 px-3 py-1.5 shadow-sm transition-all hover:opacity-95 {chipTone(
										event
									)}"
									style="top: {slotTopPx(event.slot.startHour)}px; height: {slotHeightPx(
										event.slot.startHour,
										event.slot.endHour
									)}px"
								>
									<div class="flex items-center justify-between gap-2">
										<p class="truncate text-xs font-bold">{event.title}</p>
										<span class="shrink-0 font-mono text-[10px] opacity-85">{event.code}</span>
									</div>
									<p class="truncate text-[11px] opacity-90">
										{event.slotLabel} · {event.subtitle}
									</p>
								</a>
							{/if}
						{/each}
					</div>
				</div>
			</div>

			{#if dayEvents.length === 0}
				<EmptyState
					description="Sin entregas programadas, tareas de preparación ni alertas para este día."
				>
					Día libre en agenda
				</EmptyState>
			{/if}
		</section>
	{/if}
</main>
