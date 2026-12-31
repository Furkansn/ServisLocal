'use server';

import prisma from '@/lib/prisma';
import { auth } from '@/lib/auth';
import { revalidatePath } from 'next/cache';
import {
    addDaysStr,
    computeDutySchedule,
    getIstanbulTodayStr,
    getMonthKey,
    getWeekStartMonday,
} from '@/lib/duty-scheduler';

const DEFAULT_MEMBERS = [
    { name: 'Musap', weeklyOffDays: [2], sortOrder: 1 }, // Salı yok
    { name: 'Talha', weeklyOffDays: [1], sortOrder: 2 }, // Pazartesi yok
    { name: 'Enes', weeklyOffDays: [2], sortOrder: 3 },  // Salı yok
];

async function requireAuth() {
    const session = await auth();
    if (!session?.user?.id) throw new Error('Yetkisiz işlem');
    return session;
}

async function ensureDutyDefaults(todayStr: string) {
    const [existingConfig, memberCount] = await Promise.all([
        prisma.dutyConfig.findUnique({ where: { id: 'singleton' } }),
        prisma.dutyMember.count(),
    ]);

    let config = existingConfig;
    if (!config) {
        const startMonday = getWeekStartMonday(todayStr);
        config = await prisma.dutyConfig.upsert({
            where: { id: 'singleton' },
            create: { id: 'singleton', startDate: startMonday },
            update: {},
        });
    }

    if (memberCount === 0) {
        for (const m of DEFAULT_MEMBERS) {
            await prisma.dutyMember.upsert({
                where: { name: m.name },
                create: {
                    name: m.name,
                    weeklyOffDays: m.weeklyOffDays,
                    sortOrder: m.sortOrder,
                    isActive: true,
                },
                update: {},
            });
        }
    }

    return config;
}

export async function getDutyScheduleData(selectedWeekStartParam?: string) {
    await requireAuth();

    const todayStr = getIstanbulTodayStr(new Date());
    const currentWeekStart = getWeekStartMonday(todayStr);
    const selectedWeekStart = selectedWeekStartParam
        ? getWeekStartMonday(selectedWeekStartParam)
        : currentWeekStart;
    const selectedWeekEnd = addDaysStr(selectedWeekStart, 5); // Saturday (Mon..Sat)
    const selectedMonthKey = getMonthKey(selectedWeekStart);

    const config = await ensureDutyDefaults(todayStr);

    // If user navigated earlier than anchor startDate, expand simulation start backward safely
    const simStart = config.startDate < selectedWeekStart ? config.startDate : selectedWeekStart;
    const simEnd = selectedWeekEnd > todayStr ? selectedWeekEnd : todayStr;

    const [members, weeklyServices, exceptions] = await Promise.all([
        prisma.dutyMember.findMany({
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        }),
        prisma.dutyWeeklyService.findMany({
            orderBy: { weekStart: 'asc' },
        }),
        prisma.dutyException.findMany({
            include: { member: { select: { id: true, name: true } } },
            orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
        }),
    ]);

    const { days, balances } = computeDutySchedule({
        startDate: simStart,
        endDate: simEnd,
        targetMonthKey: selectedMonthKey,
        members: members.map((m) => ({
            id: m.id,
            name: m.name,
            weeklyOffDays: m.weeklyOffDays,
            isActive: m.isActive,
            sortOrder: m.sortOrder,
        })),
        weeklyServices: weeklyServices.map((ws) => ({
            weekStart: ws.weekStart,
            memberId: ws.memberId,
        })),
        exceptions: exceptions.map((e) => ({
            id: e.id,
            type: e.type,
            memberId: e.memberId,
            startDate: e.startDate,
            endDate: e.endDate,
            note: e.note,
        })),
    });

    const todayDay = days.find((d) => d.date === todayStr) || null;
    const weekDays = days.filter((d) => d.date >= selectedWeekStart && d.date <= selectedWeekEnd);
    const currentWeekService = weeklyServices.find((ws) => ws.weekStart === currentWeekStart);
    const selectedWeekService = weeklyServices.find((ws) => ws.weekStart === selectedWeekStart);

    return {
        todayStr,
        currentWeekStart,
        selectedWeekStart,
        selectedWeekEnd,
        selectedMonthKey,
        todayDay,
        weekDays,
        currentWeekServiceMemberId: currentWeekService?.memberId || null,
        selectedWeekServiceMemberId: selectedWeekService?.memberId || null,
        members: members.map((m) => ({
            id: m.id,
            name: m.name,
            weeklyOffDays: m.weeklyOffDays,
            isActive: m.isActive,
            sortOrder: m.sortOrder,
        })),
        balances,
        exceptions: exceptions.map((e) => ({
            id: e.id,
            type: e.type,
            memberId: e.memberId,
            memberName: e.member?.name || null,
            startDate: e.startDate,
            endDate: e.endDate,
            note: e.note,
        })),
    };
}

export async function setWeeklyServiceMember(weekStart: string, memberId: string | null) {
    await requireAuth();
    const monday = getWeekStartMonday(weekStart);

    if (!memberId || memberId.trim() === '') {
        await prisma.dutyWeeklyService.deleteMany({ where: { weekStart: monday } });
    } else {
        await prisma.dutyWeeklyService.upsert({
            where: { weekStart: monday },
            create: { weekStart: monday, memberId },
            update: { memberId },
        });
    }

    revalidatePath('/tv-display');
    return { success: true };
}

export async function toggleMemberAbsentOnDate(memberId: string, dateStr: string) {
    await requireAuth();

    const existing = await prisma.dutyException.findFirst({
        where: {
            type: 'ABSENT',
            memberId,
            startDate: { lte: dateStr },
            endDate: { gte: dateStr },
        },
    });

    if (existing) {
        if (existing.startDate === dateStr && existing.endDate === dateStr) {
            await prisma.dutyException.delete({ where: { id: existing.id } });
        } else {
            // If part of a multi-day absence, remove that exception
            await prisma.dutyException.delete({ where: { id: existing.id } });
        }
    } else {
        await prisma.dutyException.create({
            data: {
                type: 'ABSENT',
                memberId,
                startDate: dateStr,
                endDate: dateStr,
                note: 'Gelmedi (Manuel)',
            },
        });
    }

    revalidatePath('/tv-display');
    return { success: true };
}

export async function addDutyException(data: {
    type: 'ABSENT' | 'ANNUAL_LEAVE' | 'HOLIDAY';
    memberId?: string | null;
    startDate: string;
    endDate: string;
    note?: string;
}) {
    await requireAuth();

    if (!data.startDate || !data.endDate) {
        throw new Error('Başlangıç ve bitiş tarihi zorunludur.');
    }
    if (data.endDate < data.startDate) {
        throw new Error('Bitiş tarihi başlangıç tarihinden önce olamaz.');
    }
    if (data.type !== 'HOLIDAY' && !data.memberId) {
        throw new Error('Lütfen bir kişi seçin.');
    }

    await prisma.dutyException.create({
        data: {
            type: data.type,
            memberId: data.type === 'HOLIDAY' ? null : data.memberId || null,
            startDate: data.startDate,
            endDate: data.endDate,
            note: data.note?.trim() || null,
        },
    });

    revalidatePath('/tv-display');
    return { success: true };
}

export async function deleteDutyException(id: string) {
    await requireAuth();
    await prisma.dutyException.delete({ where: { id } });
    revalidatePath('/tv-display');
    return { success: true };
}

export async function saveDutyMember(data: {
    id?: string;
    name: string;
    weeklyOffDays: number[];
    isActive?: boolean;
}) {
    await requireAuth();

    const cleanName = data.name.trim();
    if (!cleanName) throw new Error('İsim boş olamaz.');

    const cleanOffDays = Array.from(
        new Set(data.weeklyOffDays.filter((d) => Number.isInteger(d) && d >= 1 && d <= 6))
    ).sort((a, b) => a - b);

    if (data.id) {
        await prisma.dutyMember.update({
            where: { id: data.id },
            data: {
                name: cleanName,
                weeklyOffDays: cleanOffDays,
                isActive: data.isActive !== undefined ? data.isActive : undefined,
            },
        });
    } else {
        const count = await prisma.dutyMember.count();
        await prisma.dutyMember.create({
            data: {
                name: cleanName,
                weeklyOffDays: cleanOffDays,
                isActive: true,
                sortOrder: count + 1,
            },
        });
    }

    revalidatePath('/tv-display');
    return { success: true };
}

export async function deleteDutyMember(id: string) {
    await requireAuth();
    await prisma.dutyMember.delete({ where: { id } });
    revalidatePath('/tv-display');
    return { success: true };
}
