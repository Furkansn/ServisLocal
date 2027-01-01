'use server';

import prisma from '@/lib/prisma';
import { auth } from '@/lib/auth';
import { productSchema } from '@/lib/validations';
import { TicketStatus, AuditAction, ProductCategory } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { getSearchVariants } from '@/lib/search';

export async function getProducts(filters?: { category?: string; search?: string }) {
    const where: any = { isActive: true };

    if (filters?.category) {
        where.category = filters.category;
    }

    if (filters?.search) {
        const variants = getSearchVariants(filters.search);
        where.OR = [
            ...variants.flatMap(v => [
                { name: { contains: v, mode: 'insensitive' as const } },
                { name: { contains: v } },
                { sku: { contains: v, mode: 'insensitive' as const } },
                { sku: { contains: v } },
            ]),
        ];
    }

    const products = await prisma.product.findMany({
        where,
        orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });

    return products.map(p => ({
        ...p,
        price: Number(p.price),
        cost: p.cost ? Number(p.cost) : null,
        originalPrice: p.originalPrice ? Number(p.originalPrice) : null,
        originalCost: p.originalCost ? Number(p.originalCost) : null,
    }));
}

export async function getProductsPaginated(params?: {
    page?: number;
    pageSize?: number;
    search?: string;
    category?: string;
    source?: string;
    stock?: string;
    sortField?: 'name' | 'externalSource' | 'sku' | 'category' | 'price' | 'cost' | 'stock';
    sortDirection?: 'asc' | 'desc';
}) {
    const page = Math.max(1, params?.page || 1);
    const pageSize = Math.min(100, Math.max(10, params?.pageSize || 25));
    const sortField = params?.sortField || 'name';
    const sortDirection: 'asc' | 'desc' = params?.sortDirection === 'desc' ? 'desc' : 'asc';

    const where: any = { isActive: true };

    if (params?.category && params.category !== 'ALL') {
        where.category = params.category;
    }

    if (params?.source === 'LED') {
        where.externalSource = 'COMPANY_A_LED';
    } else if (params?.source === 'SCREEN') {
        where.externalSource = 'COMPANY_B_SCREEN';
    } else if (params?.source === 'LOCAL') {
        where.externalSource = null;
    }

    if (params?.stock === 'IN_STOCK') {
        where.stock = { gt: 0 };
    } else if (params?.stock === 'OUT_OF_STOCK') {
        where.stock = { lte: 0 };
    } else if (params?.stock === 'LOW_STOCK') {
        where.stock = { gt: 0, lte: 3 };
    }

    if (params?.search && params.search.trim()) {
        const variants = getSearchVariants(params.search.trim());
        where.OR = variants.flatMap(v => [
            { name: { contains: v, mode: 'insensitive' as const } },
            { sku: { contains: v, mode: 'insensitive' as const } },
        ]);
    }

    const orderBy: any =
        sortField === 'externalSource'
            ? [{ externalSource: { sort: sortDirection, nulls: 'last' } }, { name: 'asc' }]
            : sortField === 'sku'
            ? [{ sku: { sort: sortDirection, nulls: 'last' } }, { name: 'asc' }]
            : sortField === 'cost'
            ? [{ cost: { sort: sortDirection, nulls: 'last' } }, { name: 'asc' }]
            : [{ [sortField]: sortDirection }, { name: 'asc' }];

    const [items, filteredCount, totalCount] = await Promise.all([
        prisma.product.findMany({
            where,
            orderBy,
            skip: (page - 1) * pageSize,
            take: pageSize,
            select: {
                id: true,
                name: true,
                sku: true,
                category: true,
                price: true,
                cost: true,
                stock: true,
                isActive: true,
                externalSource: true,
                originalCurrency: true,
                originalPrice: true,
                originalCost: true,
            },
        }),
        prisma.product.count({ where }),
        prisma.product.count({ where: { isActive: true } }),
    ]);

    return {
        items: items.map(p => ({
            ...p,
            price: Number(p.price),
            cost: p.cost ? Number(p.cost) : null,
            originalPrice: p.originalPrice ? Number(p.originalPrice) : null,
            originalCost: p.originalCost ? Number(p.originalCost) : null,
        })),
        filteredCount,
        totalCount,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(filteredCount / pageSize)),
    };
}

export async function getProductById(id: string) {
    const product = await prisma.product.findUnique({ where: { id } });
    if (!product) return null;
    return {
        ...product,
        price: Number(product.price),
        cost: product.cost ? Number(product.cost) : null,
    };
}

export async function createProduct(data: {
    name: string;
    sku?: string;
    category: string;
    price: number;
    cost?: number;
    stock: number;
}) {
    const session = await auth();
    if (!session?.user?.id) throw new Error('Yetkisiz işlem');

    if (data.category === ProductCategory.SCREEN || data.category === ProductCategory.LED) {
        throw new Error('EKRAN ve LED ürünleri manuel eklenemez. Bu ürünler Zero entegrasyonu ile Satış Takip üzerinden otomatik senkronize edilmektedir.');
    }

    const product = await prisma.product.create({
        data: {
            name: data.name,
            sku: data.sku || null,
            category: data.category as any,
            price: data.price,
            cost: data.cost || null,
            stock: data.stock,
        },
    });

    return {
        ...product,
        price: Number(product.price),
        cost: product.cost ? Number(product.cost) : null,
    };
}

export async function updateProduct(id: string, data: {
    name?: string;
    sku?: string;
    category?: string;
    price?: number;
    cost?: number;
    stock?: number;
}) {
    const session = await auth();
    if (!session?.user?.id) throw new Error('Yetkisiz işlem');

    const product = await prisma.product.update({
        where: { id },
        data: {
            ...(data.name && { name: data.name }),
            ...(data.sku !== undefined && { sku: data.sku || null }),
            ...(data.category && { category: data.category as any }),
            ...(data.price !== undefined && { price: data.price }),
            ...(data.cost !== undefined && { cost: data.cost }),
            ...(data.stock !== undefined && { stock: data.stock }),
        },
    });

    return {
        ...product,
        price: Number(product.price),
        cost: product.cost ? Number(product.cost) : null,
    };
}

// ─── Accessory Sale ──────────────────────────────────────

export async function addAccessoryToTicket(data: {
    ticketId: string;
    productId: string;
    quantity: number;
    unitPrice: number;
}) {
    const session = await auth();
    if (!session?.user?.id) throw new Error('Yetkisiz işlem');
    const userRoles = (session.user as any)?.roles || [];
    const isManager = userRoles.includes('OPERATOR') || userRoles.includes('COMPANY_ADMIN') || userRoles.includes('SUPER_ADMIN');

    const ticket = await prisma.repairTicket.findUnique({ where: { id: data.ticketId } });
    if (!ticket) throw new Error('Fiş bulunamadı');
    if (ticket.status === TicketStatus.TAMAMLANDI && !isManager) {
        throw new Error('Bu fiş tamamlandığı (kapatıldığı) için sadece Servis Müdürü tarafından düzenleme yapılabilir.');
    }
    if (ticket.customerType === 'REPAIRER' && (ticket as any).currency === 'USD') {
        throw new Error('Fiş Dolar ($) cinsindedir. Aksesuar satışı yapabilmek için lütfen önce fişi güncel kurdan TL tutarına çeviriniz.');
    }

    const product = await prisma.product.findUnique({ where: { id: data.productId } });
    if (!product) throw new Error('Ürün bulunamadı');
    if (product.stock < data.quantity) throw new Error('Yetersiz stok');

    const totalPrice = data.quantity * data.unitPrice;

    return prisma.$transaction(async (tx) => {
        const accessory = await tx.ticketAccessory.create({
            data: {
                ticketId: data.ticketId,
                productId: data.productId,
                quantity: data.quantity,
                unitPrice: data.unitPrice,
                totalPrice,
                soldById: session.user.id,
            },
        });

        // Decrement stock
        await tx.product.update({
            where: { id: data.productId },
            data: { stock: { decrement: data.quantity } },
        });

        // Update ticket total
        if (ticket) {
            await tx.repairTicket.update({
                where: { id: data.ticketId },
                data: { totalAmount: Number(ticket.totalAmount) + totalPrice },
            });
        }

        return {
            ...accessory,
            unitPrice: Number(accessory.unitPrice),
            totalPrice: Number(accessory.totalPrice),
        };
    });
}

// ─── Get products by category for technician ─────────────

export async function getProductsByCategory(category: string, includeOutOfStock?: boolean) {
    const catMap: Record<string, ProductCategory> = {
        AKSESUAR: ProductCategory.ACCESSORY,
        ACCESSORY: ProductCategory.ACCESSORY,
        SCREEN: ProductCategory.SCREEN,
        EKRAN: ProductCategory.SCREEN,
        LED: ProductCategory.LED,
        LGP: ProductCategory.LGP,
    };
    const key = (category || '').toUpperCase().trim();
    const mappedCategory = catMap[key] || ProductCategory.ACCESSORY;

    const where: any = {
        category: mappedCategory,
        isActive: true,
    };

    // Hide out of stock products for technician selection unless explicitly requested
    if (!includeOutOfStock) {
        where.stock = { gt: 0 };
    }

    const products = await prisma.product.findMany({
        where,
        orderBy: { name: 'asc' },
    });

    return products.map(p => ({
        ...p,
        price: Number(p.price),
        cost: p.cost ? Number(p.cost) : null,
    }));
}

export async function removeAccessoryFromTicket(accessoryId: string) {
    const session = await auth();
    if (!session?.user?.id) throw new Error('Yetkisiz işlem');
    const userRoles = (session.user as any)?.roles || [];
    const isManager = userRoles.includes('OPERATOR') || userRoles.includes('COMPANY_ADMIN') || userRoles.includes('SUPER_ADMIN');
    const isStaff = userRoles.includes('SERVICE_STAFF');

    if (!isManager && !isStaff) {
        throw new Error('Aksesuar satışı iptal etme yetkiniz bulunmamaktadır.');
    }

    const accessory = await prisma.ticketAccessory.findUnique({
        where: { id: accessoryId },
        include: { ticket: true, product: true },
    });

    if (!accessory) throw new Error('Satış kaydı bulunamadı');

    if (accessory.ticket.status === TicketStatus.TAMAMLANDI && !isManager) {
        throw new Error('Tamamlanmış (kapatılmış) fişlerde aksesuar iptali sadece Servis Müdürü tarafından yapılabilir.');
    }

    await prisma.$transaction(async (tx) => {
        // Delete accessory record
        await tx.ticketAccessory.delete({
            where: { id: accessoryId },
        });

        // Restore stock
        await tx.product.update({
            where: { id: accessory.productId },
            data: { stock: { increment: accessory.quantity } },
        });

        // Update ticket total
        const newTotalAmount = Math.max(0, Number(accessory.ticket.totalAmount) - Number(accessory.totalPrice));
        await tx.repairTicket.update({
            where: { id: accessory.ticketId },
            data: { totalAmount: newTotalAmount },
        });

        // Audit Log
        await tx.auditLog.create({
            data: {
                ticketId: accessory.ticketId,
                entityType: 'TicketAccessory',
                entityId: accessoryId,
                action: AuditAction.DELETE,
                field: 'totalPrice',
                oldValue: `${accessory.product.name} (x${accessory.quantity} - ${accessory.totalPrice} TL)`,
                changedById: session.user.id,
            },
        });
    });

    revalidatePath(`/tickets/${accessory.ticketId}`);
    return { success: true };
}
