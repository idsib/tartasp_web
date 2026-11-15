import type { EntityId, IsoDate, IsoTimestamp, SyncedEntity } from '../shared/entities.js';

/**
 * Workers domain: employment records, worked hours and absences.
 *
 * A `staff` record is an employment row, NOT an auth user. Most workers never
 * log in; the ones who do are linked via `profileId` to `profiles`, which in
 * turn is tied to `auth.users`. This separation is what lets the app have 12
 * employees and 2 logins without inventing accounts.
 */

export type StaffRole = 'admin' | 'manager' | 'pastry_chef' | 'baker' | 'sales' | 'accountant';

export type ContractType = 'permanent' | 'temporary' | 'part_time' | 'apprentice';

export type Staff = SyncedEntity & {
	code: string;
	fullName: string;
	roleId: EntityId | null;
	/** Present only when this worker can sign in. */
	profileId: EntityId | null;
	phone?: string;
	email?: string;
	hireDate: IsoDate;
	/** ISO date of leaving, when applicable. */
	terminationDate: IsoDate | null;
	contractType: ContractType;
	/** Hourly rate in minor units. */
	hourlyRate: number | null;
	weeklyHours: number | null;
	active: boolean;
};

export type WorkLogStatus = 'draft' | 'approved' | 'rejected';

export type WorkLog = SyncedEntity & {
	staffId: EntityId;
	workDate: IsoDate;
	/** Local wall-clock times; stored as HH:mm for a human review. */
	startedAt: string | null;
	endedAt: string | null;
	breakMinutes: number;
	/** Computed hours, kept denormalised for reporting and payroll. */
	hours: number | null;
	overtimeHours: number | null;
	status: WorkLogStatus;
	approvedBy: EntityId | null;
	approvedAt: IsoTimestamp | null;
	notes?: string;
};

export type AbsenceType = 'sick' | 'vacation' | 'unpaid' | 'training' | 'other';

export type Absence = SyncedEntity & {
	staffId: EntityId;
	date: IsoDate;
	/** Inclusive end date for multi-day absences. */
	endDate: IsoDate | null;
	type: AbsenceType;
	reason?: string;
	approvedBy: EntityId | null;
};

/**
 * Worked hours between two HH:mm wall-clock times, minus the break.
 * Returns `null` when the pair is incomplete (a half-day entry).
 */
export function workedHours(
	log: Pick<WorkLog, 'startedAt' | 'endedAt' | 'breakMinutes'>
): number | null {
	if (!log.startedAt || !log.endedAt) return null;
	const start = toMinutes(log.startedAt);
	const end = toMinutes(log.endedAt);
	if (start === null || end === null) return null;
	const gross = end - start;
	if (gross < 0) return null; // overnight shifts are entered as two rows
	const net = Math.max(0, gross - Math.max(0, log.breakMinutes));
	return Math.round((net / 60) * 100) / 100;
}

/**
 * Business rule: how many of the worked hours count as overtime.
 * Everything above `dailyThreshold` for that day, in 15-minute increments.
 */
export function overtimeHours(hours: number, dailyThreshold = 8, incrementMinutes = 15): number {
	if (hours <= dailyThreshold) return 0;
	const extraMinutes = (hours - dailyThreshold) * 60;
	const rounded = Math.round(extraMinutes / incrementMinutes) * incrementMinutes;
	return rounded / 60;
}

/** Cost of a work log in minor units, for payroll previews. */
export function workLogCost(
	log: Pick<WorkLog, 'hours' | 'overtimeHours'>,
	hourlyRate: number
): number {
	if (!Number.isInteger(hourlyRate)) {
		throw new TypeError('hourlyRate must be an integer (cents)');
	}
	const hours = log.hours ?? 0;
	const overtime = log.overtimeHours ?? 0;
	// Overtime is paid at 125% by default; a configurable rate lives in app_settings.
	return Math.round(hours * hourlyRate + overtime * hourlyRate * 1.25);
}

/** Parse `HH:mm` into minutes since midnight, or `null` when invalid. */
export function toMinutes(hhmm: string): number | null {
	const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
	if (!match?.[1] || !match[2]) return null;
	return Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10);
}

/** Payroll period boundaries for a month, ISO dates. */
export function payrollPeriod(year: number, month: number): { start: IsoDate; end: IsoDate } {
	if (month < 1 || month > 12) throw new RangeError('month must be 1..12');
	const start = `${year}-${String(month).padStart(2, '0')}-01`;
	const lastDay = new Date(year, month, 0).getDate();
	const end = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
	return { start, end };
}
