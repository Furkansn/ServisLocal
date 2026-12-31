'use server';

import prisma from '@/lib/prisma';
import { auth } from '@/lib/auth';
import { AccountType, AuditAction } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { requireCollectionsFeature, requireModuleView } from '@/lib/server-permissions';

// Ensure default accounts exist
export async function getAccounts() {
    let accounts = await prisma.account.findMany({
        where: { isActive: true },
        orderBy: { createdAt: 'asc' },
    });

    if (accounts.length === 0) {
        // Seed default accounts
        await prisma.account.createMany({
            data: [
                { name: 'Nakit Kasa 1', type: AccountType.CASH, description: 'Ana Nakit Kasası' },
                { name: 'Havale Hesabı 1 (Garanti)', type: AccountType.BANK_TRANSFER, description: 'Garanti Bankası Şirket Hesabı' },
                { name: 'POS Cihazı 1 (Yapı Kredi)', type: AccountType.CREDIT_CARD, description: 'Atölye POS Terminali' },
            ],
        });
        accounts = await prisma.account.findMany({
            where: { isActive: true },
            orderBy: { createdAt: 'asc' },
        });
    }

    return accounts;
}

export async function createAccount(data: {
    name: string;
    type: AccountType;
    description?: string;
}) {
    await requireCollectionsFeature('collections.manageAccounts', true);

    if (!data.name.trim()) throw new Error('Hesap adı boş olamaz.');

    const account = await prisma.account.create({
        data: {
            name: data.name.trim(),
            type: data.type,
            description: data.description?.trim() || null,
        },
    });

    revalidatePath('/collections');
    return account;
}

export async function updateAccount(id: string, data: {
    name: string;
    type?: AccountType;
    description?: string;
    isActive?: boolean;
}) {
    await requireCollectionsFeature('collections.manageAccounts', true);

    const account = await prisma.account.update({
        where: { id },
        data: {
            name: data.name.trim(),
            ...(data.type && { type: data.type }),
            description: data.description !== undefined ? (data.description ? data.description.trim() : null) : undefined,
            isActive: data.isActive !== undefined ? data.isActive : undefined,
        },
    });

    revalidatePath('/collections');
    return account;
}

export async function deleteAccount(id: string) {
    await requireCollectionsFeature('collections.manageAccounts', true);

    const paymentCount = await prisma.payment.count({ where: { accountId: id } });
    const expenseCount = await prisma.expense.count({ where: { accountId: id } });
    const settlementCount = await prisma.accountSettlement.count({ where: { accountId: id } });

    if (paymentCount > 0 || expenseCount > 0 || settlementCount > 0) {
        await prisma.account.update({
            where: { id },
            data: { isActive: false },
        });
        revalidatePath('/collections');
        return { deleted: false, deactivated: true };
    } else {
        await prisma.account.delete({
            where: { id },
        });
        revalidatePath('/collections');
        return { deleted: true, deactivated: false };
    }
}

export async function getCollectionsData(year: number, month: number, accountId?: string) {
    const session = await auth();
    if (!session?.user?.id) throw new Error('Yetkisiz işlem');

    const startDate = new Date(year, month - 1, 1, 0, 0, 0, 0);
    const endDate = new Date(year, month, 0, 23, 59, 59, 999);

    const accounts = await getAccounts();

    // Where clause for payments in this date range
    const paymentWhere: any = {
        createdAt: {
            gte: startDate,
            lte: endDate,
        },
    };
    if (accountId && accountId !== 'ALL') {
        paymentWhere.accountId = accountId;
    }

    const payments = await prisma.payment.findMany({
        where: paymentWhere,
        include: {
            ticket: {
                select: {
                    id: true,
                    ticketNo: true,
                    requestType: true,
                    model: true,
                    brand: { select: { name: true } },
                    operations: {
                        select: {
                            operationType: true,
                        },
                    },
                    customer: { select: { name: true, phone: true } },
                    repairer: { select: { name: true, phone: true } },
                },
            },
            account: { select: { id: true, name: true, type: true } },
            receivedBy: { select: { id: true, name: true } },
            approvedBy: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
    });

    // Expenses in date range
    const expenseWhere: any = {
        createdAt: {
            gte: startDate,
            lte: endDate,
        },
    };
    if (accountId && accountId !== 'ALL') {
        expenseWhere.accountId = accountId;
    }

    const expenses = await prisma.expense.findMany({
        where: expenseWhere,
        include: {
            account: { select: { id: true, name: true, type: true } },
            createdBy: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
    });

    // Account Settlements in date range
    const settlementWhere: any = {
        createdAt: {
            gte: startDate,
            lte: endDate,
        },
    };
    if (accountId && accountId !== 'ALL') {
        settlementWhere.accountId = accountId;
    }

    const settlements = await prisma.accountSettlement.findMany({
        where: settlementWhere,
        include: {
            account: { select: { id: true, name: true, type: true } },
            performedBy: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
    });

    // Account Transfers in date range
    const transferWhere: any = {
        createdAt: {
            gte: startDate,
            lte: endDate,
        },
    };
    if (accountId && accountId !== 'ALL') {
        transferWhere.OR = [
            { fromAccountId: accountId },
            { toAccountId: accountId },
        ];
    }

    const transfers = await prisma.accountTransfer.findMany({
        where: transferWhere,
        include: {
            fromAccount: { select: { id: true, name: true, type: true } },
            toAccount: { select: { id: true, name: true, type: true } },
            performedBy: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
    });

    // All-time transactions up to endDate for calculating cumulative currentBalance
    const [allPayments, allExpenses, allSettlements, allTransfers] = await Promise.all([
        prisma.payment.findMany({
            where: { createdAt: { lte: endDate } },
            select: { accountId: true, amount: true, isApproved: true, createdAt: true },
        }),
        prisma.expense.findMany({
            where: { createdAt: { lte: endDate } },
            select: { accountId: true, amount: true, createdAt: true },
        }),
        prisma.accountSettlement.findMany({
            where: { createdAt: { lte: endDate } },
            select: { accountId: true, amount: true, createdAt: true },
            orderBy: { createdAt: 'desc' },
        }),
        prisma.accountTransfer.findMany({
            where: { createdAt: { lte: endDate } },
            select: { fromAccountId: true, toAccountId: true, amount: true, createdAt: true },
        }),
    ]);

    // Compute Account Balances & Summaries
    const accountSummaries = accounts.map(acc => {
        // Transactions strictly before this month (opening balance / devir from previous months)
        const prevPayments = allPayments.filter(p => (p.accountId === acc.id || (!p.accountId && acc.type === 'CASH')) && p.createdAt < startDate);
        const prevExpenses = allExpenses.filter(e => e.accountId === acc.id && e.createdAt < startDate);
        const prevSettlements = allSettlements.filter(s => s.accountId === acc.id && s.createdAt < startDate);
        const prevTransfersIn = allTransfers.filter(t => t.toAccountId === acc.id && t.createdAt < startDate);
        const prevTransfersOut = allTransfers.filter(t => t.fromAccountId === acc.id && t.createdAt < startDate);

        const openingBalance = prevPayments.reduce((sum, p) => sum + Number(p.amount), 0) +
            prevTransfersIn.reduce((sum, t) => sum + Number(t.amount), 0) -
            prevExpenses.reduce((sum, e) => sum + Number(e.amount), 0) -
            prevSettlements.reduce((sum, s) => sum + Number(s.amount), 0) -
            prevTransfersOut.reduce((sum, t) => sum + Number(t.amount), 0);

        // Period transactions (all transactions within this month)
        const monthAccPayments = payments.filter(p => p.accountId === acc.id || (!p.accountId && acc.type === 'CASH'));
        const monthAccExpenses = expenses.filter(e => e.accountId === acc.id);
        const monthAccTransfersIn = transfers.filter(t => t.toAccountId === acc.id);
        const monthAccTransfersOut = transfers.filter(t => t.fromAccountId === acc.id);
        const monthAccSettlements = settlements.filter(s => s.accountId === acc.id);

        const totalCollected = monthAccPayments.reduce((sum, p) => sum + Number(p.amount), 0);
        const totalApproved = monthAccPayments.filter(p => p.isApproved).reduce((sum, p) => sum + Number(p.amount), 0);
        const totalPending = monthAccPayments.filter(p => !p.isApproved).reduce((sum, p) => sum + Number(p.amount), 0);
        const totalExpenses = monthAccExpenses.reduce((sum, e) => sum + Number(e.amount), 0);
        const totalSettled = monthAccSettlements.reduce((sum, s) => sum + Number(s.amount), 0);
        const totalTransfersIn = monthAccTransfersIn.reduce((sum, t) => sum + Number(t.amount), 0);
        const totalTransfersOut = monthAccTransfersOut.reduce((sum, t) => sum + Number(t.amount), 0);

        // Closing balance = Opening Balance + Collections + TransfersIn - Expenses - Settlements - TransfersOut
        const currentBalance = openingBalance + totalCollected + totalTransfersIn - totalExpenses - totalSettled - totalTransfersOut;

        return {
            account: acc,
            openingBalance,
            totalCollected,
            totalApproved,
            totalPending,
            totalExpenses,
            totalSettled,
            totalTransfersOut,
            totalTransfersIn,
            currentBalance,
        };
    });

    return {
        accounts,
        accountSummaries,
        payments: payments.map(p => ({
            ...p,
            amount: Number(p.amount),
        })),
        expenses: expenses.map(e => ({
            ...e,
            amount: Number(e.amount),
        })),
        settlements: settlements.map(s => ({
            ...s,
            amount: Number(s.amount),
        })),
        transfers: transfers.map(t => ({
            ...t,
            amount: Number(t.amount),
        })),
    };
}

export async function getCollectionsExportData(options: {
    year?: number;
    month?: number;
    accountId?: string;
    allTime?: boolean;
}) {
    await requireCollectionsFeature('collections.exportExcel', true);

    const accounts = await getAccounts();
    const { year, month, accountId, allTime } = options;

    let dateFilter: any = {};
    if (!allTime) {
        if (year && month && month >= 1 && month <= 12) {
            const startDate = new Date(year, month - 1, 1, 0, 0, 0, 0);
            const endDate = new Date(year, month, 0, 23, 59, 59, 999);
            dateFilter = {
                gte: startDate,
                lte: endDate,
            };
        } else if (year) {
            const startDate = new Date(year, 0, 1, 0, 0, 0, 0);
            const endDate = new Date(year, 11, 31, 23, 59, 59, 999);
            dateFilter = {
                gte: startDate,
                lte: endDate,
            };
        }
    }

    // Payments filter
    const paymentWhere: any = {};
    if (Object.keys(dateFilter).length > 0) {
        paymentWhere.createdAt = dateFilter;
    }
    if (accountId && accountId !== 'ALL') {
        paymentWhere.accountId = accountId;
    }

    const payments = await prisma.payment.findMany({
        where: paymentWhere,
        include: {
            ticket: {
                select: {
                    id: true,
                    ticketNo: true,
                    requestType: true,
                    model: true,
                    serialNo: true,
                    brand: { select: { name: true } },
                    operations: {
                        select: {
                            operationType: true,
                        },
                    },
                    customer: { select: { name: true, phone: true } },
                    repairer: { select: { name: true, phone: true } },
                },
            },
            account: { select: { id: true, name: true, type: true } },
            receivedBy: { select: { id: true, name: true } },
            approvedBy: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
    });

    // Expenses filter
    const expenseWhere: any = {};
    if (Object.keys(dateFilter).length > 0) {
        expenseWhere.createdAt = dateFilter;
    }
    if (accountId && accountId !== 'ALL') {
        expenseWhere.accountId = accountId;
    }

    const expenses = await prisma.expense.findMany({
        where: expenseWhere,
        include: {
            account: { select: { id: true, name: true, type: true } },
            createdBy: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
    });

    // Settlements filter
    const settlementWhere: any = {};
    if (Object.keys(dateFilter).length > 0) {
        settlementWhere.createdAt = dateFilter;
    }
    if (accountId && accountId !== 'ALL') {
        settlementWhere.accountId = accountId;
    }

    const settlements = await prisma.accountSettlement.findMany({
        where: settlementWhere,
        include: {
            account: { select: { id: true, name: true, type: true } },
            performedBy: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
    });

    // Transfers filter
    const transferWhere: any = {};
    if (Object.keys(dateFilter).length > 0) {
        transferWhere.createdAt = dateFilter;
    }
    if (accountId && accountId !== 'ALL') {
        transferWhere.OR = [
            { fromAccountId: accountId },
            { toAccountId: accountId },
        ];
    }

    const transfers = await prisma.accountTransfer.findMany({
        where: transferWhere,
        include: {
            fromAccount: { select: { id: true, name: true, type: true } },
            toAccount: { select: { id: true, name: true, type: true } },
            performedBy: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
    });

    // Compute Account Balances
    const accountSummaries = accounts.map(acc => {
        const accPayments = payments.filter(p => p.accountId === acc.id || (!p.accountId && acc.type === 'CASH'));
        const accApprovedPayments = accPayments.filter(p => p.isApproved);
        const accPendingPayments = accPayments.filter(p => !p.isApproved);
        const accExpenses = expenses.filter(e => e.accountId === acc.id);
        const accSettlements = settlements.filter(s => s.accountId === acc.id);
        const accTransfersOut = transfers.filter(t => t.fromAccountId === acc.id);
        const accTransfersIn = transfers.filter(t => t.toAccountId === acc.id);

        const totalCollected = accPayments.reduce((sum, p) => sum + Number(p.amount), 0);
        const totalApproved = accApprovedPayments.reduce((sum, p) => sum + Number(p.amount), 0);
        const totalPending = accPendingPayments.reduce((sum, p) => sum + Number(p.amount), 0);
        const totalExpenses = accExpenses.reduce((sum, e) => sum + Number(e.amount), 0);
        const totalSettled = accSettlements.reduce((sum, s) => sum + Number(s.amount), 0);
        const totalTransfersOut = accTransfersOut.reduce((sum, t) => sum + Number(t.amount), 0);
        const totalTransfersIn = accTransfersIn.reduce((sum, t) => sum + Number(t.amount), 0);
        const currentBalance = totalCollected + totalTransfersIn - totalExpenses - totalSettled - totalTransfersOut;

        return {
            account: acc,
            totalCollected,
            totalApproved,
            totalPending,
            totalExpenses,
            totalSettled,
            totalTransfersOut,
            totalTransfersIn,
            currentBalance,
        };
    });

    return {
        accounts,
        accountSummaries,
        payments: payments.map(p => ({
            ...p,
            amount: Number(p.amount),
        })),
        expenses: expenses.map(e => ({
            ...e,
            amount: Number(e.amount),
        })),
        settlements: settlements.map(s => ({
            ...s,
            amount: Number(s.amount),
        })),
        transfers: transfers.map(t => ({
            ...t,
            amount: Number(t.amount),
        })),
    };
}

export async function approvePayment(paymentId: string) {
    const { session } = await requireCollectionsFeature('collections.approvePayments', true);

    const updated = await prisma.payment.update({
        where: { id: paymentId },
        data: {
            isApproved: true,
            approvedAt: new Date(),
            approvedById: session.user.id,
        },
    });

    revalidatePath('/collections');
    return {
        ...updated,
        amount: Number(updated.amount),
    };
}

export async function unapprovePayment(paymentId: string) {
    await requireCollectionsFeature('collections.approvePayments', true);

    const updated = await prisma.payment.update({
        where: { id: paymentId },
        data: {
            isApproved: false,
            approvedAt: null,
            approvedById: null,
        },
    });

    revalidatePath('/collections');
    return {
        ...updated,
        amount: Number(updated.amount),
    };
}

export async function updatePaymentAccount(paymentId: string, targetAccountId: string) {
    const { session } = await requireCollectionsFeature('collections.manageTransfers', true);

    const payment = await prisma.payment.findUnique({
        where: { id: paymentId },
        include: { account: true },
    });

    if (!payment) throw new Error('Ödeme kaydı bulunamadı');

    const targetAccount = await prisma.account.findUnique({ where: { id: targetAccountId } });
    if (!targetAccount) throw new Error('Hedef hesap bulunamadı');

    const updated = await prisma.payment.update({
        where: { id: paymentId },
        data: {
            accountId: targetAccountId,
        },
    });

    await prisma.auditLog.create({
        data: {
            ticketId: payment.ticketId,
            entityType: 'Payment',
            entityId: paymentId,
            action: AuditAction.UPDATE,
            field: 'accountId',
            oldValue: payment.account?.name || payment.method,
            newValue: targetAccount.name,
            changedById: session.user.id,
        },
    });

    revalidatePath('/collections');
    revalidatePath(`/tickets/${payment.ticketId}`);
    return {
        ...updated,
        amount: Number(updated.amount),
    };
}

export async function createAccountTransfer(data: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    notes?: string;
}) {
    const { session } = await requireCollectionsFeature('collections.manageTransfers', true);

    if (!data.fromAccountId || !data.toAccountId) {
        throw new Error('Kaynak ve hedef hesaplar seçilmelidir.');
    }
    if (data.fromAccountId === data.toAccountId) {
        throw new Error('Kaynak ve hedef hesap aynı olamaz.');
    }
    if (data.amount <= 0) {
        throw new Error('Transfer tutarı 0\'dan büyük olmalıdır.');
    }

    const transfer = await prisma.accountTransfer.create({
        data: {
            fromAccountId: data.fromAccountId,
            toAccountId: data.toAccountId,
            amount: data.amount,
            performedById: session.user.id,
            notes: data.notes?.trim() || 'Hesaplar Arası Virman / Transfer',
        },
        include: {
            fromAccount: { select: { name: true } },
            toAccount: { select: { name: true } },
        },
    });

    await prisma.auditLog.create({
        data: {
            entityType: 'AccountTransfer',
            entityId: transfer.id,
            action: AuditAction.CREATE,
            field: 'amount',
            newValue: `${data.amount} (${transfer.fromAccount.name} -> ${transfer.toAccount.name})`,
            changedById: session.user.id,
        },
    });

    revalidatePath('/collections');
    return {
        ...transfer,
        amount: Number(transfer.amount),
    };
}

export async function addExpense(data: {
    title: string;
    amount: number;
    accountId: string;
    category?: string;
    recipient?: string;
    notes?: string;
}) {
    const { session } = await requireCollectionsFeature('collections.manageExpenses', true);

    if (!data.title.trim()) throw new Error('Gider başlığı girilmelidir.');
    if (data.amount <= 0) throw new Error('Tutar 0\'dan büyük olmalıdır.');
    if (!data.accountId) throw new Error('Ödemenin yapıldığı kasa/hesap seçilmelidir.');

    const category = data.category?.trim() || 'Genel Gider';
    const notesText = [
        data.recipient?.trim() ? `Alıcı/Tedarikçi: ${data.recipient.trim()}` : null,
        data.notes?.trim() || null,
    ].filter(Boolean).join(' · ');

    const expense = await prisma.expense.create({
        data: {
            title: data.title.trim(),
            amount: data.amount,
            category,
            accountId: data.accountId,
            createdById: session.user.id,
            notes: notesText || null,
        },
    });

    revalidatePath('/collections');
    return {
        ...expense,
        amount: Number(expense.amount),
    };
}

export async function resetAccountBalance(data: {
    accountId: string;
    amount: number;
    notes?: string;
    year?: number;
    month?: number;
}) {
    const { session } = await requireCollectionsFeature('collections.settleCash', true);

    if (data.amount <= 0) throw new Error('Sıfırlanacak tutar 0\'dan büyük olmalıdır.');

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;

    if (data.year && data.month) {
        if (data.year !== currentYear || data.month !== currentMonth) {
            throw new Error('Geçmiş dönemlere ait kasalar geriye dönük sıfırlanamaz. Bakiye yeni aya devretmiştir.');
        }
    }

    const settlement = await prisma.accountSettlement.create({
        data: {
            accountId: data.accountId,
            amount: data.amount,
            performedById: session.user.id,
            notes: data.notes?.trim() || 'Kasa Sıfırlama / Paranın Alınması',
        },
    });

    revalidatePath('/collections');
    return {
        ...settlement,
        amount: Number(settlement.amount),
    };
}

export async function logCashBalancesToggle(opened: boolean) {
    const session = await auth();
    if (!session?.user?.id) return { success: false };

    try {
        await prisma.auditLog.create({
            data: {
                entityType: 'CASH_BALANCES',
                entityId: 'ALL',
                action: AuditAction.UPDATE,
                field: 'view_cash_balances',
                oldValue: opened ? 'CLOSED' : 'OPENED',
                newValue: opened ? 'OPENED' : 'CLOSED',
                changedById: session.user.id,
            },
        });
        return { success: true };
    } catch (e) {
        console.error('AuditLog error for cash balances toggle:', e);
        return { success: false };
    }
}

export interface UnpaidTicketItem {
    id: string;
    ticketNo: string;
    status: string;
    requestType: string;
    brandName: string;
    model: string;
    currency: string;
    repairPrice: number;
    totalAmount: number;
    paidAmount: number;
    remaining: number;
    createdAt: string;
}

export interface UnpaidPartyItem {
    key: string;
    id: string;
    type: 'CUSTOMER' | 'REPAIRER';
    name: string;
    phone: string;
    unpaidCount: number;
    totalRemaining: number;
    hasUsdTickets: boolean;
    latestTicketAt: string | null;
    tickets: UnpaidTicketItem[];
}

export async function getUnpaidTicketsForCollections(): Promise<{ parties: UnpaidPartyItem[] }> {
    await requireModuleView('collections');

    const [tickets, customers, repairers] = await Promise.all([
        prisma.repairTicket.findMany({
            where: {
                status: { notIn: ['IPTAL', 'IADE'] },
                closedWithoutPayment: false,
            },
            select: {
                id: true,
                ticketNo: true,
                status: true,
                requestType: true,
                customerType: true,
                customerId: true,
                repairerId: true,
                model: true,
                currency: true,
                repairPrice: true,
                totalAmount: true,
                paidAmount: true,
                createdAt: true,
                brand: { select: { name: true } },
                customer: { select: { id: true, name: true, phone: true } },
                repairer: { select: { id: true, name: true, phone: true } },
            },
            orderBy: { createdAt: 'desc' },
        }),
        prisma.customer.findMany({
            select: { id: true, name: true, phone: true },
            orderBy: { name: 'asc' },
        }),
        prisma.repairer.findMany({
            select: { id: true, name: true, phone: true },
            orderBy: { name: 'asc' },
        }),
    ]);

    const partyMap = new Map<string, UnpaidPartyItem>();

    for (const c of customers) {
        const key = `CUSTOMER:${c.id}`;
        partyMap.set(key, {
            key,
            id: c.id,
            type: 'CUSTOMER',
            name: c.name,
            phone: c.phone || '',
            unpaidCount: 0,
            totalRemaining: 0,
            hasUsdTickets: false,
            latestTicketAt: null,
            tickets: [],
        });
    }

    for (const r of repairers) {
        const key = `REPAIRER:${r.id}`;
        partyMap.set(key, {
            key,
            id: r.id,
            type: 'REPAIRER',
            name: r.name,
            phone: r.phone || '',
            unpaidCount: 0,
            totalRemaining: 0,
            hasUsdTickets: false,
            latestTicketAt: null,
            tickets: [],
        });
    }

    for (const t of tickets) {
        const total = Number(t.totalAmount || 0);
        const repairPrice = Number(t.repairPrice || 0);
        const paid = Number(t.paidAmount || 0);
        const isUsdRepairer = t.customerType === 'REPAIRER' && t.currency === 'USD';
        const effectiveTotal = isUsdRepairer ? Math.max(total, repairPrice) : total;
        const remaining = Math.round((effectiveTotal - paid) * 100) / 100;

        if (remaining <= 0.009) continue;

        const isRepairer = t.customerType === 'REPAIRER' && t.repairerId;
        const key = isRepairer
            ? `REPAIRER:${t.repairerId}`
            : t.customerId
            ? `CUSTOMER:${t.customerId}`
            : null;
        if (!key) continue;

        let party = partyMap.get(key);
        if (!party) {
            const name = isRepairer ? (t.repairer?.name || 'Bilinmeyen Tamirci') : (t.customer?.name || 'Bilinmeyen Müşteri');
            const phone = isRepairer ? (t.repairer?.phone || '') : (t.customer?.phone || '');
            party = {
                key,
                id: isRepairer ? t.repairerId! : t.customerId!,
                type: isRepairer ? 'REPAIRER' : 'CUSTOMER',
                name,
                phone,
                unpaidCount: 0,
                totalRemaining: 0,
                hasUsdTickets: false,
                latestTicketAt: null,
                tickets: [],
            };
            partyMap.set(key, party);
        }

        const createdIso = t.createdAt.toISOString();
        party.tickets.push({
            id: t.id,
            ticketNo: t.ticketNo,
            status: t.status,
            requestType: t.requestType,
            brandName: t.brand?.name || '',
            model: t.model || '',
            currency: t.currency || 'TRY',
            repairPrice,
            totalAmount: total,
            paidAmount: paid,
            remaining,
            createdAt: createdIso,
        });
        party.unpaidCount += 1;
        if (!isUsdRepairer) {
            party.totalRemaining = Math.round((party.totalRemaining + remaining) * 100) / 100;
        } else {
            party.hasUsdTickets = true;
        }
        if (!party.latestTicketAt || createdIso > party.latestTicketAt) {
            party.latestTicketAt = createdIso;
        }
    }

    const parties = Array.from(partyMap.values()).sort((a, b) => {
        if (a.unpaidCount > 0 && b.unpaidCount === 0) return -1;
        if (a.unpaidCount === 0 && b.unpaidCount > 0) return 1;
        if (a.unpaidCount > 0 && b.unpaidCount > 0) {
            if (a.latestTicketAt && b.latestTicketAt && a.latestTicketAt !== b.latestTicketAt) {
                return b.latestTicketAt.localeCompare(a.latestTicketAt);
            }
            return b.totalRemaining - a.totalRemaining;
        }
        return a.name.localeCompare(b.name, 'tr');
    });

    return { parties };
}

