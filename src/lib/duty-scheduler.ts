export type DutyTaskKey = 'TOILET' | 'MOP' | 'TRASH' | 'KITCHEN';

export interface DutyTaskMeta {
    key: DutyTaskKey;
    label: string;
    icon: string;
    weight: number;
    serviceEligible: boolean;
    cadence: 'DAILY' | 'EVERY_2_WORKDAYS';
    color: string;
    bg: string;
    border: string;
}

export const DUTY_TASKS: Record<DutyTaskKey, DutyTaskMeta> = {
    TOILET: {
        key: 'TOILET',
        label: 'Tuvalet',
        icon: '🚽',
        weight: 2,
        serviceEligible: false,
        cadence: 'EVERY_2_WORKDAYS',
        color: '#f472b6',
        bg: 'rgba(244, 114, 182, 0.16)',
        border: 'rgba(244, 114, 182, 0.45)',
    },
    MOP: {
        key: 'MOP',
        label: 'Paspas',
        icon: '🧹',
        weight: 1,
        serviceEligible: false,
        cadence: 'EVERY_2_WORKDAYS',
        color: '#a78bfa',
        bg: 'rgba(167, 139, 250, 0.16)',
        border: 'rgba(167, 139, 250, 0.45)',
    },
    TRASH: {
        key: 'TRASH',
        label: 'Çöp',
        icon: '🗑️',
        weight: 1,
        serviceEligible: true,
        cadence: 'DAILY',
        color: '#38bdf8',
        bg: 'rgba(56, 189, 248, 0.16)',
        border: 'rgba(56, 189, 248, 0.45)',
    },
    KITCHEN: {
        key: 'KITCHEN',
        label: 'Mutfak',
        icon: '🍽️',
        weight: 1,
        serviceEligible: false,
        cadence: 'DAILY',
        color: '#34d399',
        bg: 'rgba(52, 211, 153, 0.16)',
        border: 'rgba(52, 211, 153, 0.45)',
    },
};

export const ISO_WEEKDAY_LABELS: Record<number, string> = {
    1: 'Pazartesi',
    2: 'Salı',
    3: 'Çarşamba',
    4: 'Perşembe',
    5: 'Cuma',
    6: 'Cumartesi',
    7: 'Pazar',
};

export const ISO_WEEKDAY_SHORT: Record<number, string> = {
    1: 'Pzt',
    2: 'Sal',
    3: 'Çar',
    4: 'Per',
    5: 'Cum',
    6: 'Cmt',
    7: 'Paz',
};

export interface DutyMemberInput {
    id: string;
    name: string;
    weeklyOffDays: number[]; // 1=Mon ... 6=Sat
    isActive: boolean;
    sortOrder: number;
}

export interface DutyWeeklyServiceInput {
    weekStart: string; // YYYY-MM-DD (Monday)
    memberId: string;
}

export interface DutyExceptionInput {
    id: string;
    type: 'ABSENT' | 'ANNUAL_LEAVE' | 'HOLIDAY' | string;
    memberId: string | null;
    startDate: string; // YYYY-MM-DD
    endDate: string;   // YYYY-MM-DD
    note?: string | null;
}

export interface DutyTaskAssignment {
    task: DutyTaskKey;
    memberId: string;
    memberName: string;
    weight: number;
}

export interface MemberDayStatus {
    memberId: string;
    memberName: string;
    status: 'AVAILABLE' | 'WEEKLY_OFF' | 'ABSENT' | 'ANNUAL_LEAVE';
    isOnService: boolean;
    exceptionId?: string;
    note?: string | null;
}

export interface ComputedDutyDay {
    date: string;           // YYYY-MM-DD
    isoWeekday: number;     // 1..7
    weekStart: string;      // Monday YYYY-MM-DD
    isSunday: boolean;
    isHoliday: boolean;
    holidayNote?: string | null;
    holidayExceptionId?: string;
    isWorkday: boolean;
    isToiletDay: boolean;
    isMopDay: boolean;
    serviceMemberId: string | null;
    serviceMemberName: string | null;
    memberStatuses: MemberDayStatus[];
    assignments: DutyTaskAssignment[];
}

export interface MemberBalanceSummary {
    memberId: string;
    memberName: string;
    monthPoints: number;
    cumulativePoints: number;
    carryOverDiff: number; // difference from team average (+ means above avg, - means below avg)
    toiletCountMonth: number;
    taskCountMonth: number;
}

// ─── Pure Date Utilities (Timezone-safe YYYY-MM-DD) ──────

export function parseDateUTC(dateStr: string): Date {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
}

export function formatDateUTC(date: Date): string {
    const y = date.getUTCFullYear();
    const m = String(date.getUTCMonth() + 1).padStart(2, '0');
    const d = String(date.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export function addDaysStr(dateStr: string, days: number): string {
    const dt = parseDateUTC(dateStr);
    dt.setUTCDate(dt.getUTCDate() + days);
    return formatDateUTC(dt);
}

/** ISO weekday: 1 = Monday ... 6 = Saturday, 7 = Sunday */
export function getIsoWeekday(dateStr: string): number {
    const day = parseDateUTC(dateStr).getUTCDay();
    return day === 0 ? 7 : day;
}

/** Returns Monday (YYYY-MM-DD) of the week containing dateStr */
export function getWeekStartMonday(dateStr: string): string {
    const iso = getIsoWeekday(dateStr);
    return addDaysStr(dateStr, -(iso - 1));
}

export function getMonthKey(dateStr: string): string {
    return dateStr.slice(0, 7); // YYYY-MM
}

export function getIstanbulTodayStr(now: Date = new Date()): string {
    const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Istanbul',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    });
    return formatter.format(now); // YYYY-MM-DD
}

export function getIstanbulClockParts(now: Date = new Date()): {
    dateStr: string;
    isoWeekday: number;
    hour: number;
    minute: number;
    second: number;
} {
    const dateStr = getIstanbulTodayStr(now);
    const isoWeekday = getIsoWeekday(dateStr);
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Istanbul',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
    }).formatToParts(now);

    const getNum = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
    return {
        dateStr,
        isoWeekday,
        hour: getNum('hour'),
        minute: getNum('minute'),
        second: getNum('second'),
    };
}

/**
 * Returns closing-time alert info for TV Display:
 * - Mon–Fri: 08:00–18:00 → alert window 17:30–18:00 (30 min before close)
 * - Saturday: 08:00–17:00 → alert window 16:30–17:00 (30 min before close)
 * - Sunday / Holiday: no alert
 */
export function getClosingAlertStatus(now: Date, isTodayHoliday: boolean): {
    isAlertWindow: boolean;
    minutesLeft: number;
    closingLabel: string;
    workingHoursLabel: string;
} {
    const { isoWeekday, hour, minute } = getIstanbulClockParts(now);
    if (isoWeekday === 7 || isTodayHoliday) {
        return {
            isAlertWindow: false,
            minutesLeft: 0,
            closingLabel: '',
            workingHoursLabel: isoWeekday === 7 ? 'Pazar — Kapalı' : 'Resmi Tatil',
        };
    }

    const isSaturday = isoWeekday === 6;
    const closeMinutes = isSaturday ? 17 * 60 : 18 * 60;
    const alertStartMinutes = closeMinutes - 30;
    const nowMinutes = hour * 60 + minute;

    const isAlertWindow = nowMinutes >= alertStartMinutes && nowMinutes < closeMinutes;
    const minutesLeft = Math.max(0, closeMinutes - nowMinutes);

    return {
        isAlertWindow,
        minutesLeft,
        closingLabel: isSaturday ? '17:00' : '18:00',
        workingHoursLabel: isSaturday ? 'Cumartesi 08:00 - 17:00' : 'Hafta İçi 08:00 - 18:00',
    };
}

// ─── Core Deterministic Fair Duty Scheduler ───────────────

export function computeDutySchedule(params: {
    startDate: string;          // Anchor start date (YYYY-MM-DD)
    endDate: string;            // Inclusive end date (YYYY-MM-DD)
    targetMonthKey: string;     // YYYY-MM for monthly stats display
    members: DutyMemberInput[];
    weeklyServices: DutyWeeklyServiceInput[];
    exceptions: DutyExceptionInput[];
}): {
    days: ComputedDutyDay[];
    balances: MemberBalanceSummary[];
} {
    const activeMembers = [...params.members]
        .filter((m) => m.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'tr'));

    const memberById = new Map(activeMembers.map((m) => [m.id, m]));
    const weeklyServiceMap = new Map(params.weeklyServices.map((ws) => [ws.weekStart, ws.memberId]));

    // Cumulative fairness ledger across continuous calendar (handles monthly balance + carry-over)
    const cumulativePoints: Record<string, number> = {};
    const monthPoints: Record<string, number> = {};
    const monthToiletCount: Record<string, number> = {};
    const monthTaskCount: Record<string, number> = {};
    const taskTypeCount: Record<string, Record<DutyTaskKey, number>> = {};
    const lastTaskWorkday: Record<string, Record<DutyTaskKey, number>> = {};

    for (const m of activeMembers) {
        cumulativePoints[m.id] = 0;
        monthPoints[m.id] = 0;
        monthToiletCount[m.id] = 0;
        monthTaskCount[m.id] = 0;
        taskTypeCount[m.id] = { TOILET: 0, MOP: 0, TRASH: 0, KITCHEN: 0 };
        lastTaskWorkday[m.id] = { TOILET: -999, MOP: -999, TRASH: -999, KITCHEN: -999 };
    }

    const days: ComputedDutyDay[] = [];
    let workdayIndex = 0;
    let cursor = params.startDate <= params.endDate ? params.startDate : params.endDate;

    while (cursor <= params.endDate) {
        const isoWeekday = getIsoWeekday(cursor);
        const weekStart = getWeekStartMonday(cursor);
        const isSunday = isoWeekday === 7;

        const holidayExc = params.exceptions.find(
            (e) => e.type === 'HOLIDAY' && cursor >= e.startDate && cursor <= e.endDate
        );
        const isHoliday = Boolean(holidayExc);
        const isWorkday = !isSunday && !isHoliday;

        const rawServiceId = weeklyServiceMap.get(weekStart) || null;
        const serviceMember = rawServiceId ? memberById.get(rawServiceId) || null : null;

        // Compute member statuses for this day
        const memberStatuses: MemberDayStatus[] = activeMembers.map((m) => {
            const annualExc = params.exceptions.find(
                (e) =>
                    e.type === 'ANNUAL_LEAVE' &&
                    e.memberId === m.id &&
                    cursor >= e.startDate &&
                    cursor <= e.endDate
            );
            if (annualExc) {
                return {
                    memberId: m.id,
                    memberName: m.name,
                    status: 'ANNUAL_LEAVE',
                    isOnService: serviceMember?.id === m.id,
                    exceptionId: annualExc.id,
                    note: annualExc.note,
                };
            }

            const absentExc = params.exceptions.find(
                (e) =>
                    e.type === 'ABSENT' &&
                    e.memberId === m.id &&
                    cursor >= e.startDate &&
                    cursor <= e.endDate
            );
            if (absentExc) {
                return {
                    memberId: m.id,
                    memberName: m.name,
                    status: 'ABSENT',
                    isOnService: serviceMember?.id === m.id,
                    exceptionId: absentExc.id,
                    note: absentExc.note,
                };
            }

            if (m.weeklyOffDays.includes(isoWeekday)) {
                return {
                    memberId: m.id,
                    memberName: m.name,
                    status: 'WEEKLY_OFF',
                    isOnService: serviceMember?.id === m.id,
                };
            }

            return {
                memberId: m.id,
                memberName: m.name,
                status: 'AVAILABLE',
                isOnService: serviceMember?.id === m.id,
            };
        });

        const assignments: DutyTaskAssignment[] = [];
        let isToiletDay = false;
        let isMopDay = false;

        if (isWorkday) {
            // Tuvalet and Paspas both run every 2 workdays on alternating days so daily workload stays balanced
            isToiletDay = workdayIndex % 2 === 0;
            isMopDay = workdayIndex % 2 === 1;
            const availableIds = memberStatuses
                .filter((s) => s.status === 'AVAILABLE')
                .map((s) => s.memberId);

            if (availableIds.length > 0) {
                // Order tasks heaviest/non-service first, with TRASH (service-eligible) last
                // so the 2-person spread rule always places the service person on TRASH when needed
                const todayTasks: DutyTaskKey[] = isToiletDay
                    ? ['TOILET', 'KITCHEN', 'TRASH']
                    : ['MOP', 'KITCHEN', 'TRASH'];

                const todayWeight: Record<string, number> = {};
                const assignedSet = new Set<string>();
                for (const id of availableIds) todayWeight[id] = 0;

                for (let tIdx = 0; tIdx < todayTasks.length; tIdx++) {
                    const taskKey = todayTasks[tIdx];
                    const meta = DUTY_TASKS[taskKey];

                    // Service person rule: on service week, can ONLY do TRASH
                    // (unless nobody else is available today at all)
                    let candidates = meta.serviceEligible
                        ? [...availableIds]
                        : availableIds.filter((id) => id !== serviceMember?.id);

                    if (candidates.length === 0) {
                        candidates = [...availableIds];
                    }

                    // Hard minimum-2-people spread rule:
                    // If >= 2 distinct people are available today and we are on the final task
                    // with only 1 distinct person assigned so far, force a 2nd person if eligible.
                    const isLastTask = tIdx === todayTasks.length - 1;
                    if (isLastTask && availableIds.length >= 2 && assignedSet.size === 1) {
                        const unassignedCandidates = candidates.filter((id) => !assignedSet.has(id));
                        if (unassignedCandidates.length > 0) {
                            candidates = unassignedCandidates;
                        }
                    }

                    // Rank candidates:
                    // 1. Balance cumulative points (monthly + carry-over) PLUS strong same-day spread weight
                    //    so duties spread cleanly across >= 2 people and heavy toilet person gets relief today.
                    // 2. Lowest cumulative points
                    // 3. Least recently performed this specific task
                    // 4. Fewest lifetime times performing this specific task
                    // 5. Stable member sortOrder
                    candidates.sort((aId, bId) => {
                        const scoreA = cumulativePoints[aId] + todayWeight[aId] * 2.0;
                        const scoreB = cumulativePoints[bId] + todayWeight[bId] * 2.0;
                        if (scoreA !== scoreB) return scoreA - scoreB;

                        if (cumulativePoints[aId] !== cumulativePoints[bId]) {
                            return cumulativePoints[aId] - cumulativePoints[bId];
                        }

                        const lastA = lastTaskWorkday[aId][taskKey];
                        const lastB = lastTaskWorkday[bId][taskKey];
                        if (lastA !== lastB) return lastA - lastB;

                        const countA = taskTypeCount[aId][taskKey];
                        const countB = taskTypeCount[bId][taskKey];
                        if (countA !== countB) return countA - countB;

                        const mA = memberById.get(aId)!;
                        const mB = memberById.get(bId)!;
                        return mA.sortOrder - mB.sortOrder;
                    });

                    const winnerId = candidates[0];
                    const winner = memberById.get(winnerId)!;

                    assignments.push({
                        task: taskKey,
                        memberId: winner.id,
                        memberName: winner.name,
                        weight: meta.weight,
                    });

                    assignedSet.add(winnerId);
                    todayWeight[winnerId] += meta.weight;
                    cumulativePoints[winnerId] += meta.weight;
                    taskTypeCount[winnerId][taskKey] += 1;
                    lastTaskWorkday[winnerId][taskKey] = workdayIndex;

                    if (getMonthKey(cursor) === params.targetMonthKey) {
                        monthPoints[winnerId] += meta.weight;
                        monthTaskCount[winnerId] += 1;
                        if (taskKey === 'TOILET') {
                            monthToiletCount[winnerId] += 1;
                        }
                    }
                }
            }

            workdayIndex += 1;
        }

        days.push({
            date: cursor,
            isoWeekday,
            weekStart,
            isSunday,
            isHoliday,
            holidayNote: holidayExc?.note,
            holidayExceptionId: holidayExc?.id,
            isWorkday,
            isToiletDay,
            isMopDay,
            serviceMemberId: serviceMember?.id || null,
            serviceMemberName: serviceMember?.name || null,
            memberStatuses,
            assignments,
        });

        cursor = addDaysStr(cursor, 1);
    }

    const totalCum = activeMembers.reduce((sum, m) => sum + (cumulativePoints[m.id] || 0), 0);
    const avgCum = activeMembers.length > 0 ? totalCum / activeMembers.length : 0;

    const balances: MemberBalanceSummary[] = activeMembers.map((m) => ({
        memberId: m.id,
        memberName: m.name,
        monthPoints: monthPoints[m.id] || 0,
        cumulativePoints: cumulativePoints[m.id] || 0,
        carryOverDiff: Math.round(((cumulativePoints[m.id] || 0) - avgCum) * 10) / 10,
        toiletCountMonth: monthToiletCount[m.id] || 0,
        taskCountMonth: monthTaskCount[m.id] || 0,
    }));

    return { days, balances };
}
