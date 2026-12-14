<script lang="ts">
	import TopBar from '#lib/components/layout/top-bar.svelte';
	import Card from '#lib/components/ui/card.svelte';
	import Button from '#lib/components/ui/button.svelte';
	import Icon from '#lib/components/ui/icon.svelte';
	import Input from '#lib/components/ui/input.svelte';
	import MoneyInput from '#lib/components/ui/money-input.svelte';
	import Select from '#lib/components/ui/select.svelte';
	import ConfirmDialog from '#lib/components/ui/confirm-dialog.svelte';
	import EmptyState from '#lib/components/data/empty-state.svelte';
	import FinanceChart from '#lib/components/expenses/finance-chart.svelte';
	import {
		createExpense,
		deleteExpense,
		updateExpense,
		watchFinances,
		type FinancesSnapshot
	} from '#lib/client/expenses/repository.js';
	import {
		extractAvailableYears,
		extractSuppliers,
		filterExpenses,
		summarizeYearFinances,
		type FinanceExpense
	} from '#lib/domain/expenses/expense.js';
	import { expenseFormSchema } from '#lib/schemas/expenses.js';
	import { sync } from '#lib/stores/sync.svelte.js';
	import { centsToInput, formatMoney } from '#lib/core/money.js';
	import { fromIsoDate, today } from '#lib/core/dates.js';
	import type { PageProps } from './$types';

	/**
	 * Gastos / Beneficios financial dashboard.
	 *
	 * Replaces the Stock section in the bottom navigation. Reads orders,
	 * payments, and expenses from Dexie via `liveQuery` so calculations update
	 * immediately whenever orders or expenses are modified, online or offline.
	 */

	let { data }: PageProps = $props();

	const MONTH_NAMES = [
		'Enero',
		'Febrero',
		'Marzo',
		'Abril',
		'Mayo',
		'Junio',
		'Julio',
		'Agosto',
		'Septiembre',
		'Octubre',
		'Noviembre',
		'Diciembre'
	] as const;

	const initialToday = today();
	// Refreshed when the tab regains focus: a tablet can keep this page open
	// across midnight, and "current month" must follow the calendar.
	let referenceToday = $state(initialToday);
	const currentYear = $derived(Number.parseInt(referenceToday.slice(0, 4), 10));
	const currentMonth = $derived(Number.parseInt(referenceToday.slice(5, 7), 10));

	const canRead = $derived(data.user.permissions.includes('reports.read'));
	const canWrite = $derived(data.user.permissions.includes('inventory.write'));

	let snapshot = $state<FinancesSnapshot | null>(null);
	let loaded = $state(false);

	// Dashboard period selector
	let selectedYear = $state(Number.parseInt(initialToday.slice(0, 4), 10));
	let selectedMonth = $state(Number.parseInt(initialToday.slice(5, 7), 10));

	// History filters (stored as strings because <select> binds to strings)
	let filterYear = $state(initialToday.slice(0, 4));
	let filterMonth = $state(String(Number.parseInt(initialToday.slice(5, 7), 10)));
	let filterSupplier = $state('all');

	// Expense form state (shared for create & edit)
	let editingId = $state<string | null>(null);
	let supplierName = $state('');
	let amountText = $state('');
	let purchasedAt = $state(initialToday);
	let formError = $state<string | null>(null);
	let formNotice = $state<string | null>(null);
	let saving = $state(false);
	let formSection: HTMLElement | null = $state(null);

	// Delete confirmation dialog state
	let pendingDelete = $state<FinanceExpense | null>(null);
	let deleting = $state(false);
	let deleteError = $state<string | null>(null);

	$effect(() => {
		const subscription = watchFinances().subscribe({
			next: (value) => {
				snapshot = value;
				loaded = true;
			},
			error: (error) => {
				console.error('No se pudieron leer los datos financieros', error);
				loaded = true;
			}
		});

		void sync.sync();
		return () => subscription.unsubscribe();
	});

	$effect(() => {
		const refreshToday = () => {
			if (document.visibilityState === 'visible') referenceToday = today();
		};
		document.addEventListener('visibilitychange', refreshToday);
		window.addEventListener('focus', refreshToday);
		return () => {
			document.removeEventListener('visibilitychange', refreshToday);
			window.removeEventListener('focus', refreshToday);
		};
	});

	const orders = $derived(snapshot?.orders ?? []);
	const payments = $derived(snapshot?.payments ?? []);
	const expenses = $derived(snapshot?.expenses ?? []);

	const availableYears = $derived.by(() => {
		const years = extractAvailableYears(orders, expenses, currentYear);
		return years.includes(selectedYear) ? years : [...years, selectedYear].sort((a, b) => b - a);
	});
	const availableSuppliers = $derived(extractSuppliers(expenses));

	const yearMonths = $derived(summarizeYearFinances(orders, payments, expenses, selectedYear));
	const monthSummary = $derived(
		yearMonths[selectedMonth - 1] ?? {
			year: selectedYear,
			month: selectedMonth,
			yearMonth: `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`,
			orderCount: 0,
			expenseCount: 0,
			totalSold: 0,
			totalCollected: 0,
			totalPending: 0,
			totalSpent: 0,
			profit: 0
		}
	);

	const filteredExpenses = $derived(
		filterExpenses(expenses, {
			year: filterYear === 'all' ? 'all' : Number.parseInt(filterYear, 10),
			month: filterMonth === 'all' ? 'all' : Number.parseInt(filterMonth, 10),
			supplier: filterSupplier
		})
	);

	const filteredTotal = $derived(filteredExpenses.reduce((sum, item) => sum + item.amount, 0));

	function selectPeriod(year: number, month: number) {
		selectedYear = year;
		selectedMonth = month;
		filterYear = String(year);
		filterMonth = String(month);
	}

	function stepMonth(delta: -1 | 1) {
		let nextMonth = selectedMonth + delta;
		let nextYear = selectedYear;
		if (nextMonth < 1) {
			nextMonth = 12;
			nextYear -= 1;
		} else if (nextMonth > 12) {
			nextMonth = 1;
			nextYear += 1;
		}
		selectPeriod(nextYear, nextMonth);
	}

	function resetForm() {
		editingId = null;
		supplierName = '';
		amountText = '';
		referenceToday = today();
		purchasedAt = referenceToday;
		formError = null;
	}

	function startEdit(expense: FinanceExpense) {
		editingId = expense.id;
		supplierName = expense.supplierName;
		amountText = centsToInput(expense.amount);
		purchasedAt = expense.purchasedAt;
		formError = null;
		formNotice = null;
		formSection?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}

	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (!canWrite || saving) return;

		formError = null;
		formNotice = null;

		const parsed = expenseFormSchema.safeParse({
			supplierName,
			amount: amountText,
			purchasedAt
		});
		if (!parsed.success) {
			formError = parsed.error.issues[0]?.message ?? 'Revisa los datos del gasto.';
			return;
		}

		saving = true;
		try {
			if (editingId) {
				await updateExpense(editingId, parsed.data);
				formNotice = `Gasto de ${parsed.data.supplierName} actualizado.`;
			} else {
				await createExpense({
					...parsed.data,
					createdBy: data.user.id
				});
				formNotice = `Gasto de ${parsed.data.supplierName} registrado.`;
			}
			resetForm();
			void sync.sync();
		} catch (error) {
			formError = error instanceof Error ? error.message : 'No se pudo guardar el gasto.';
		} finally {
			saving = false;
		}
	}

	async function confirmDelete() {
		if (!pendingDelete || deleting) return;

		deleting = true;
		deleteError = null;
		try {
			const deletedSupplier = pendingDelete.supplierName;
			await deleteExpense(pendingDelete.id);
			if (editingId === pendingDelete.id) resetForm();
			pendingDelete = null;
			formNotice = `Gasto de ${deletedSupplier} eliminado.`;
			void sync.sync();
		} catch (error) {
			deleteError = error instanceof Error ? error.message : 'No se pudo eliminar el gasto.';
		} finally {
			deleting = false;
		}
	}

	function formatPurchaseDate(iso: string): string {
		if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
		return new Intl.DateTimeFormat('es-ES', {
			day: 'numeric',
			month: 'short',
			year: 'numeric'
		}).format(fromIsoDate(iso));
	}

	const deleteDescription = $derived.by(() => {
		if (!pendingDelete) return '';
		return `${pendingDelete.supplierName} · ${formatMoney(pendingDelete.amount)} (${formatPurchaseDate(pendingDelete.purchasedAt)}). Se descontará automáticamente del total de gastos.`;
	});
</script>

<svelte:head>
	<title>Gastos / Beneficios · Tartas Paola</title>
</svelte:head>

<TopBar title="Gastos" />

<main class="mx-auto max-w-2xl px-4 py-5 pb-28 lg:max-w-6xl">
	{#if !canRead}
		<EmptyState description="Pide a un administrador que active el permiso correspondiente.">
			Sin acceso a gastos y beneficios
		</EmptyState>
	{:else}
		{#if sync.pendingWrites > 0 || sync.lastError}
			<div
				class="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-status-warn/15 px-3.5 py-2.5 text-xs font-medium text-status-warn ring-1 ring-status-warn/25 ring-inset"
				role="status"
			>
				<div class="min-w-0">
					<p>
						{#if sync.pendingWrites > 0}
							{sync.pendingWrites === 1
								? '1 cambio pendiente de sincronizar'
								: `${sync.pendingWrites} cambios pendientes de sincronizar`}
						{:else}
							{sync.lastError}
						{/if}
						{#if !sync.online}
							· se enviarán al recuperar la conexión
						{/if}
					</p>
					{#if sync.lastDetail}
						<p class="mt-0.5 truncate text-[11px] opacity-85">{sync.lastDetail}</p>
					{/if}
				</div>
				{#if sync.online}
					<button
						type="button"
						onclick={() => void sync.retry()}
						disabled={sync.status === 'syncing'}
						class="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-status-warn/20 px-2.5 text-xs font-semibold text-status-warn transition-colors hover:bg-status-warn/30 disabled:opacity-50"
					>
						<Icon name="sync" class="size-3.5 {sync.status === 'syncing' ? 'animate-spin' : ''}" />
						<span>{sync.status === 'syncing' ? 'Sincronizando…' : 'Sincronizar ahora'}</span>
					</button>
				{/if}
			</div>
		{/if}

		<!-- Selector de mes y año -------------------------------------------- -->
		<section class="mb-5" aria-label="Selector de mes y año">
			<Card class="p-3.5">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<div class="flex items-center gap-1.5">
						<button
							type="button"
							onclick={() => stepMonth(-1)}
							aria-label="Mes anterior"
							class="inline-flex size-10 items-center justify-center rounded-xl border border-cream-300/80 bg-white/80 text-chocolate-700 transition-colors hover:bg-cream-100 active:scale-95 dark:border-white/10 dark:bg-cream-200 dark:hover:bg-cream-300"
						>
							<Icon name="chevron-left" class="size-4" />
						</button>

						<select
							aria-label="Mes seleccionado"
							value={String(selectedMonth)}
							onchange={(event) => {
								const month = Number.parseInt(event.currentTarget.value, 10);
								selectPeriod(selectedYear, month);
							}}
							class="h-10 rounded-xl border border-cream-300 bg-white px-3 text-sm font-semibold text-chocolate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-chocolate-300/70 dark:bg-cream-200/80"
						>
							{#each MONTH_NAMES as name, index (name)}
								<option value={String(index + 1)}>{name}</option>
							{/each}
						</select>

						<select
							aria-label="Año seleccionado"
							value={String(selectedYear)}
							onchange={(event) => {
								const year = Number.parseInt(event.currentTarget.value, 10);
								selectPeriod(year, selectedMonth);
							}}
							class="h-10 rounded-xl border border-cream-300 bg-white px-3 text-sm font-semibold text-chocolate-900 tabular-nums outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-chocolate-300/70 dark:bg-cream-200/80"
						>
							{#each availableYears as year (year)}
								<option value={String(year)}>{year}</option>
							{/each}
						</select>

						<button
							type="button"
							onclick={() => stepMonth(1)}
							aria-label="Mes siguiente"
							class="inline-flex size-10 items-center justify-center rounded-xl border border-cream-300/80 bg-white/80 text-chocolate-700 transition-colors hover:bg-cream-100 active:scale-95 dark:border-white/10 dark:bg-cream-200 dark:hover:bg-cream-300"
						>
							<Icon name="chevron-right" class="size-4" />
						</button>
					</div>

					{#if selectedYear !== currentYear || selectedMonth !== currentMonth}
						<button
							type="button"
							onclick={() => selectPeriod(currentYear, currentMonth)}
							class="inline-flex h-10 items-center rounded-xl border border-cream-300/80 bg-cream-50 px-3 text-xs font-semibold text-brand-700 transition-colors hover:border-brand-400 dark:border-white/10 dark:bg-cream-200 dark:text-brand-300"
						>
							Mes actual
						</button>
					{/if}
				</div>
			</Card>
		</section>

		<!-- Indicadores económicos --------------------------------------------- -->
		<section class="mb-5" aria-label="Indicadores económicos">
			{#if !loaded}
				<p class="py-6 text-center text-sm text-chocolate-500">Cargando resumen financiero…</p>
			{:else}
				<div class="grid grid-cols-2 gap-3">
					<div class="surface-card p-4">
						<p class="text-xs font-medium text-chocolate-500">Total vendido</p>
						<p class="mt-1.5 text-2xl font-bold tracking-tight text-chocolate-900 tabular-nums">
							{formatMoney(monthSummary.totalSold)}
						</p>
						<p class="mt-0.5 text-xs text-chocolate-500">
							{monthSummary.orderCount === 1
								? '1 pedido activo'
								: `${monthSummary.orderCount} pedidos activos`}
						</p>
					</div>

					<div class="surface-card p-4">
						<p class="text-xs font-medium text-chocolate-500">Total cobrado</p>
						<p class="mt-1.5 text-2xl font-bold tracking-tight text-status-ok tabular-nums">
							{formatMoney(monthSummary.totalCollected)}
						</p>
						<p class="mt-0.5 text-xs text-chocolate-500">Cobros registrados</p>
					</div>

					<div class="surface-card p-4">
						<p class="text-xs font-medium text-chocolate-500">Total pendiente de cobro</p>
						<p
							class="mt-1.5 text-2xl font-bold tracking-tight tabular-nums {monthSummary.totalPending >
							0
								? 'text-status-warn'
								: 'text-chocolate-900'}"
						>
							{formatMoney(monthSummary.totalPending)}
						</p>
						<p class="mt-0.5 text-xs text-chocolate-500">
							{monthSummary.totalPending > 0 ? 'Incluido en ingresos' : 'Todo cobrado'}
						</p>
					</div>

					<div class="surface-card p-4">
						<p class="text-xs font-medium text-chocolate-500">Total gastado</p>
						<p class="mt-1.5 text-2xl font-bold tracking-tight text-status-danger tabular-nums">
							{formatMoney(monthSummary.totalSpent)}
						</p>
						<p class="mt-0.5 text-xs text-chocolate-500">
							{monthSummary.expenseCount === 1
								? '1 compra registrada'
								: `${monthSummary.expenseCount} compras registradas`}
						</p>
					</div>

					<div class="surface-card col-span-2 flex items-center justify-between gap-3 p-4">
						<div>
							<p class="text-xs font-medium text-chocolate-500">Beneficio mensual</p>
							<p class="mt-1 text-xs text-chocolate-500">
								{formatMoney(monthSummary.totalCollected)} cobrado − {formatMoney(
									monthSummary.totalSpent
								)} gastado
							</p>
						</div>
						<p
							class="text-2xl font-bold tracking-tight tabular-nums {monthSummary.profit >= 0
								? 'text-status-ok'
								: 'text-status-danger'}"
						>
							{formatMoney(monthSummary.profit)}
						</p>
					</div>
				</div>
			{/if}
		</section>

		<!-- Gráfico de ingresos, gastos y beneficios --------------------------- -->
		<section class="mb-5" aria-label="Gráfico financiero">
			<Card class="p-4">
				<FinanceChart
					months={yearMonths}
					{selectedMonth}
					year={selectedYear}
					onSelectMonth={(month) => selectPeriod(selectedYear, month)}
				/>
			</Card>
		</section>

		<!-- Registro / edición de gastos --------------------------------------- -->
		{#if canWrite}
			<section bind:this={formSection} class="mb-5" aria-label="Registrar gasto">
				<Card class="p-4">
					<div class="mb-3 flex items-center justify-between gap-2">
						<h2 class="text-base font-semibold text-chocolate-900">
							{editingId ? 'Editar gasto' : 'Registrar gasto'}
						</h2>
						{#if editingId}
							<button
								type="button"
								onclick={resetForm}
								class="text-xs font-medium text-chocolate-500 hover:text-chocolate-900"
							>
								Cancelar edición
							</button>
						{/if}
					</div>

					{#if formNotice}
						<div
							class="mb-3 flex items-center justify-between gap-2 rounded-xl bg-status-ok/14 px-3.5 py-2.5 text-sm text-status-ok ring-1 ring-status-ok/25 ring-inset"
							role="status"
						>
							<p>{formNotice}</p>
							<button
								type="button"
								onclick={() => (formNotice = null)}
								aria-label="Cerrar aviso"
								class="inline-flex size-6 items-center justify-center rounded-md hover:bg-status-ok/15"
							>
								<Icon name="close" class="size-3.5" />
							</button>
						</div>
					{/if}

					<form class="flex flex-col gap-3" onsubmit={handleSubmit}>
						<Input
							label="Supermercado/Proveedor"
							name="supplierName"
							placeholder="Ej. Mercadona, Lidl…"
							list="expense-suppliers-datalist"
							required
							bind:value={supplierName}
						/>
						<datalist id="expense-suppliers-datalist">
							{#each availableSuppliers as supplier (supplier)}
								<option value={supplier}></option>
							{/each}
						</datalist>

						<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
							<MoneyInput label="Precio total" name="amount" required bind:value={amountText} />
							<Input
								label="Fecha de compra"
								name="purchasedAt"
								type="date"
								required
								bind:value={purchasedAt}
							/>
						</div>

						{#if formError}
							<p
								class="rounded-lg bg-status-danger/15 px-3 py-2 text-sm text-status-danger"
								role="alert"
							>
								{formError}
							</p>
						{/if}

						<div class="flex flex-wrap items-center gap-2 pt-1">
							<Button type="submit" loading={saving}>
								<Icon name={editingId ? 'edit' : 'plus'} class="size-4" />
								<span>{editingId ? 'Guardar cambios' : 'Registrar gasto'}</span>
							</Button>
							{#if editingId}
								<Button variant="secondary" onclick={resetForm} disabled={saving}>Cancelar</Button>
							{/if}
						</div>
					</form>
				</Card>
			</section>
		{/if}

		<!-- Histórico de gastos ------------------------------------------------ -->
		<section aria-label="Histórico de gastos">
			<div class="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
				<h2 class="text-xs font-semibold tracking-wider text-chocolate-500 uppercase">
					Histórico de gastos
				</h2>
				<p class="text-xs text-chocolate-500 tabular-nums">
					{filteredExpenses.length === 1 ? '1 registro' : `${filteredExpenses.length} registros`} ·
					<span class="font-semibold text-chocolate-900">{formatMoney(filteredTotal)}</span>
				</p>
			</div>

			<Card class="mb-3 p-3.5">
				<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
					<Select label="Mes" name="filterMonth" bind:value={filterMonth}>
						<option value="all">Todos los meses</option>
						{#each MONTH_NAMES as name, index (name)}
							<option value={String(index + 1)}>{name}</option>
						{/each}
					</Select>

					<Select label="Año" name="filterYear" bind:value={filterYear}>
						<option value="all">Todos los años</option>
						{#each availableYears as year (year)}
							<option value={String(year)}>{year}</option>
						{/each}
					</Select>

					<Select label="Proveedor" name="filterSupplier" bind:value={filterSupplier}>
						<option value="all">Todos los proveedores</option>
						{#each availableSuppliers as supplier (supplier)}
							<option value={supplier}>{supplier}</option>
						{/each}
					</Select>
				</div>
			</Card>

			{#if !loaded}
				<p class="py-8 text-center text-sm text-chocolate-500">Cargando gastos…</p>
			{:else if filteredExpenses.length === 0}
				<EmptyState
					description="No hay compras registradas con los filtros seleccionados. Registra un gasto arriba o cambia los filtros."
				>
					Sin gastos en este periodo
				</EmptyState>
			{:else}
				<ul class="flex flex-col gap-2" aria-label="Lista de gastos">
					{#each filteredExpenses as expense (expense.id)}
						<li class="surface-card flex items-center justify-between gap-3 p-3.5">
							<div class="min-w-0 flex-1">
								<p class="truncate text-sm font-medium text-chocolate-900">
									{expense.supplierName}
								</p>
								<p class="mt-0.5 text-xs text-chocolate-500">
									{formatPurchaseDate(expense.purchasedAt)}
								</p>
							</div>

							<div class="flex shrink-0 items-center gap-1.5">
								<p class="mr-1 text-sm font-semibold text-status-danger tabular-nums">
									{formatMoney(expense.amount)}
								</p>
								{#if canWrite}
									<button
										type="button"
										onclick={() => startEdit(expense)}
										aria-label={`Editar gasto de ${expense.supplierName}`}
										class="inline-flex size-9 items-center justify-center rounded-lg text-chocolate-500 transition-colors hover:bg-chocolate-100 hover:text-chocolate-900 dark:hover:bg-white/10"
									>
										<Icon name="edit" class="size-4" />
									</button>
									<button
										type="button"
										onclick={() => {
											deleteError = null;
											pendingDelete = expense;
										}}
										aria-label={`Eliminar gasto de ${expense.supplierName}`}
										class="inline-flex size-9 items-center justify-center rounded-lg text-chocolate-400 transition-colors hover:bg-status-danger/10 hover:text-status-danger"
									>
										<Icon name="trash" class="size-4" />
									</button>
								{/if}
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/if}

	<ConfirmDialog
		open={pendingDelete !== null}
		title="¿Eliminar este gasto?"
		description={deleteDescription}
		confirmLabel="Sí, eliminar"
		busy={deleting}
		error={deleteError}
		onconfirm={confirmDelete}
		oncancel={() => {
			if (deleting) return;
			pendingDelete = null;
			deleteError = null;
		}}
	/>
</main>
