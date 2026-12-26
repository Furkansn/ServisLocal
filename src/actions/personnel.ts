'use server';

import prisma from '@/lib/prisma';
import { auth } from '@/lib/auth';
import bcrypt from 'bcryptjs';
import { Role } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import {
    isSuperAdminRole,
    normalizePermissionsMap,
    type PermissionLevel,
} from '@/lib/permissions';
import { requireModuleEdit, requireModuleView } from '@/lib/server-permissions';

export async function getPersonnel() {
    await requireModuleView('personnel');

    return prisma.personnel.findMany({
        select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            isActive: true,
            canAccessWeb: true,
            canAccessMobile: true,
            permissions: true,
            createdAt: true,
            roles: true,
        },
        orderBy: { name: 'asc' },
    });
}

export async function getActivePersonnelNames() {
    const session = await auth();
    if (!session?.user?.id) throw new Error('Yetkisiz işlem');

    return prisma.personnel.findMany({
        where: { isActive: true },
        select: {
            id: true,
            name: true,
            isActive: true,
            roles: { select: { role: true } },
        },
        orderBy: { name: 'asc' },
    });
}

export async function getPersonnelByRole(role: Role) {
    return prisma.personnel.findMany({
        where: {
            isActive: true,
            roles: { some: { role } },
        },
        orderBy: { name: 'asc' },
    });
}

export async function createPersonnel(data: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    roles: string[];
    canAccessWeb?: boolean;
    canAccessMobile?: boolean;
    permissions?: Record<string, PermissionLevel> | null;
}) {
    const ctx = await requireModuleEdit('personnel');

    if (data.roles.includes('SUPER_ADMIN') && !ctx.isSuperAdmin) {
        throw new Error('Süper Admin rolü sadece Süper Admin tarafından atanabilir.');
    }

    if (data.roles.includes('COMPANY_ADMIN') && !ctx.isSuperAdmin) {
        throw new Error('Firma Admini rolü sadece Süper Admin tarafından atanabilir.');
    }

    const emailNormalized = data.email.trim().toLowerCase();
    const existing = await prisma.personnel.findFirst({
        where: { email: { equals: emailNormalized, mode: 'insensitive' } },
    });
    if (existing) throw new Error('Bu e-posta adresi zaten kullanılıyor.');

    const passwordHash = await bcrypt.hash(data.password, 12);
    const targetIsSuperAdmin = isSuperAdminRole(data.roles);
    const canAccessWeb = targetIsSuperAdmin ? true : data.canAccessWeb !== false;
    const canAccessMobile = targetIsSuperAdmin ? true : data.canAccessMobile !== false;
    const normalizedPermissions =
        !targetIsSuperAdmin && data.permissions
            ? normalizePermissionsMap(data.permissions)
            : null;

    const created = await prisma.personnel.create({
        data: {
            name: data.name.trim(),
            email: emailNormalized,
            passwordHash,
            phone: data.phone?.trim() || null,
            canAccessWeb,
            canAccessMobile,
            permissions: normalizedPermissions as any,
            roles: {
                create: data.roles.map((role) => ({ role: role as Role })),
            },
        },
        include: { roles: true },
    });

    revalidatePath('/personnel');
    return created;
}

export async function updatePersonnelRoles(personnelId: string, roles: string[]) {
    const ctx = await requireModuleEdit('personnel');

    const target = await prisma.personnel.findUnique({
        where: { id: personnelId },
        include: { roles: true },
    });
    if (!target) throw new Error('Personel bulunamadı.');

    const targetRoles = target.roles.map((r) => r.role as string);
    if (targetRoles.includes('SUPER_ADMIN') && !ctx.isSuperAdmin) {
        throw new Error('Süper Admin hesapları üzerinde sadece Süper Admin işlem yapabilir.');
    }
    if (targetRoles.includes('COMPANY_ADMIN') && !ctx.isSuperAdmin) {
        throw new Error('Firma Admini hesapları üzerinde sadece Süper Admin işlem yapabilir.');
    }
    if ((roles.includes('SUPER_ADMIN') || roles.includes('COMPANY_ADMIN')) && !ctx.isSuperAdmin) {
        throw new Error('Süper Admin veya Firma Admini rolü sadece Süper Admin tarafından atanabilir.');
    }

    await prisma.personnelRole.deleteMany({ where: { personnelId } });
    await prisma.personnelRole.createMany({
        data: roles.map((role) => ({
            personnelId,
            role: role as Role,
        })),
    });

    revalidatePath('/personnel');
    return prisma.personnel.findUnique({
        where: { id: personnelId },
        include: { roles: true },
    });
}

export async function updatePersonnel(
    id: string,
    data: {
        name: string;
        email: string;
        phone?: string;
        password?: string;
        isActive: boolean;
        roles: string[];
        canAccessWeb?: boolean;
        canAccessMobile?: boolean;
        permissions?: Record<string, PermissionLevel> | null;
    }
) {
    const ctx = await requireModuleEdit('personnel');

    const target = await prisma.personnel.findUnique({
        where: { id },
        include: { roles: true },
    });
    if (!target) throw new Error('Personel bulunamadı.');

    const targetRoles = target.roles.map((r) => r.role as string);
    const targetIsSuperAdmin = targetRoles.includes('SUPER_ADMIN');
    const targetIsCompanyAdmin = targetRoles.includes('COMPANY_ADMIN');

    if (targetIsSuperAdmin && !ctx.isSuperAdmin) {
        throw new Error('Süper Admin hesapları üzerinde sadece Süper Admin işlem yapabilir.');
    }

    if (targetIsCompanyAdmin && !ctx.isSuperAdmin && ctx.userId !== id) {
        throw new Error('Diğer Firma Admini hesapları üzerinde sadece Süper Admin değişiklik yapabilir.');
    }

    if (data.roles.includes('SUPER_ADMIN') && !ctx.isSuperAdmin) {
        throw new Error('Süper Admin rolü sadece Süper Admin tarafından atanabilir.');
    }

    if (data.roles.includes('COMPANY_ADMIN') && !ctx.isSuperAdmin && !targetIsCompanyAdmin) {
        throw new Error('Firma Admini rolü sadece Süper Admin tarafından atanabilir.');
    }

    // Prevent Super Admin from removing their own SUPER_ADMIN role or deactivating themselves
    if (ctx.userId === id && targetIsSuperAdmin) {
        if (!data.roles.includes('SUPER_ADMIN')) {
            throw new Error('Kendi hesabınızdan Süper Admin yetkisini kaldıramazsınız.');
        }
        if (!data.isActive) {
            throw new Error('Kendi hesabınızı pasife alamazsınız.');
        }
    }

    const emailNormalized = data.email.trim().toLowerCase();
    const existing = await prisma.personnel.findFirst({
        where: { email: { equals: emailNormalized, mode: 'insensitive' } },
    });
    if (existing && existing.id !== id) {
        throw new Error('Bu e-posta adresi başka bir personel tarafından kullanılıyor.');
    }

    const nextIsSuperAdmin = isSuperAdminRole(data.roles);
    const updateData: any = {
        name: data.name.trim(),
        email: emailNormalized,
        phone: data.phone?.trim() || null,
        isActive: data.isActive,
        canAccessWeb: nextIsSuperAdmin ? true : data.canAccessWeb !== false,
        canAccessMobile: nextIsSuperAdmin ? true : data.canAccessMobile !== false,
        permissions: nextIsSuperAdmin
            ? null
            : data.permissions
                ? normalizePermissionsMap(data.permissions)
                : null,
    };

    if (data.password && data.password.trim() !== '') {
        updateData.passwordHash = await bcrypt.hash(data.password, 12);
    }

    await prisma.personnelRole.deleteMany({ where: { personnelId: id } });

    updateData.roles = {
        create: data.roles.map((role) => ({ role: role as Role })),
    };

    const updated = await prisma.personnel.update({
        where: { id },
        data: updateData,
        include: { roles: true },
    });

    revalidatePath('/personnel');
    return updated;
}

export async function deletePersonnel(id: string) {
    const ctx = await requireModuleEdit('personnel');

    if (ctx.userId === id) {
        throw new Error('Kendi hesabınızı silemezsiniz.');
    }

    const target = await prisma.personnel.findUnique({
        where: { id },
        include: { roles: true },
    });

    if (!target) {
        throw new Error('Silinmek istenen personel bulunamadı.');
    }

    const targetRoles = target.roles.map((r) => r.role as string);
    if (targetRoles.includes('SUPER_ADMIN') && !ctx.isSuperAdmin) {
        throw new Error('Süper Admin hesapları üzerinde sadece Süper Admin işlem yapabilir.');
    }

    if (targetRoles.includes('COMPANY_ADMIN') && !ctx.isSuperAdmin) {
        throw new Error('Firma Admini hesapları üzerinde sadece Süper Admin işlem yapabilir.');
    }

    // Check all related records across the system
    const [
        createdTickets,
        assignedTickets,
        serviceAssignments,
        photos,
        ops,
        accessories,
        receivedPayments,
        approvedPayments,
        expenses,
        settlements,
        transfers,
        statusChanges,
        customerNotes,
        repairerNotes,
        auditLogs,
    ] = await Promise.all([
        prisma.repairTicket.count({ where: { createdById: id } }),
        prisma.repairTicket.count({ where: { assignedTechnicianId: id } }),
        prisma.serviceRecord.count({ where: { assignedPersonnelId: id } }),
        prisma.ticketPhoto.count({ where: { uploadedById: id } }),
        prisma.ticketOperation.count({ where: { performedById: id } }),
        prisma.ticketAccessory.count({ where: { soldById: id } }),
        prisma.payment.count({ where: { receivedById: id } }),
        prisma.payment.count({ where: { approvedById: id } }),
        prisma.expense.count({ where: { createdById: id } }),
        prisma.accountSettlement.count({ where: { performedById: id } }),
        prisma.accountTransfer.count({ where: { performedById: id } }),
        prisma.statusHistory.count({ where: { changedById: id } }),
        prisma.customerNote.count({ where: { personnelId: id } }),
        prisma.repairerNote.count({ where: { personnelId: id } }),
        prisma.auditLog.count({ where: { changedById: id } }),
    ]);

    const totalActivity =
        createdTickets +
        assignedTickets +
        serviceAssignments +
        photos +
        ops +
        accessories +
        receivedPayments +
        approvedPayments +
        expenses +
        settlements +
        transfers +
        statusChanges +
        customerNotes +
        repairerNotes +
        auditLogs;

    if (totalActivity === 0) {
        await prisma.personnelRole.deleteMany({ where: { personnelId: id } });
        await prisma.personnel.delete({ where: { id } });
        revalidatePath('/personnel');
        return {
            deleted: true,
            deactivated: false,
            message: `"${target.name}" adlı personel sistemden tamamen silindi.`,
        };
    } else {
        await prisma.repairTicket.updateMany({
            where: { assignedTechnicianId: id, status: { notIn: ['TAMAMLANDI', 'IPTAL', 'IADE'] } },
            data: { assignedTechnicianId: null },
        });

        await prisma.serviceRecord.updateMany({
            where: { assignedPersonnelId: id, status: { in: ['PLANNED', 'ASSIGNED'] } },
            data: { assignedPersonnelId: null, status: 'PLANNED' },
        });

        await prisma.personnel.update({
            where: { id },
            data: { isActive: false },
        });

        revalidatePath('/personnel');
        return {
            deleted: false,
            deactivated: true,
            message: `"${target.name}" adlı personelin geçmişe ait ${totalActivity} adet işlem/kasa kaydı bulunduğu için HESAP PASİFE ALINDI ve tüm sisteme giriş yetkileri sonlandırıldı.`,
        };
    }
}
