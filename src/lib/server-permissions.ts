'use server';

import { auth } from '@/lib/auth';
import {
    canEditModule,
    canViewModule,
    isCompanyAdminRole,
    isSuperAdminRole,
    resolveCollectionsFeature,
    type CollectionsFeatureKey,
    type PermissionsMap,
} from '@/lib/permissions';

export async function getSessionPermissionContext() {
    const session = await auth();
    if (!session?.user?.id) {
        throw new Error('Oturum açmanız gerekiyor.');
    }
    const user = session.user as any;
    const roles: string[] = Array.isArray(user.roles) ? user.roles : [];
    const permissions: PermissionsMap | null = user.permissions || null;
    const canAccessWeb: boolean = user.canAccessWeb !== false;
    const canAccessMobile: boolean = user.canAccessMobile !== false;

    return {
        session,
        userId: session.user.id as string,
        roles,
        permissions,
        canAccessWeb,
        canAccessMobile,
        isSuperAdmin: isSuperAdminRole(roles),
        isCompanyAdmin: isCompanyAdminRole(roles),
    };
}

export async function requireModuleView(moduleKey: string) {
    const ctx = await getSessionPermissionContext();
    if (!canViewModule(moduleKey, ctx)) {
        throw new Error('Bu modülü görüntüleme yetkiniz bulunmamaktadır.');
    }
    return ctx;
}

export async function requireModuleEdit(moduleKey: string) {
    const ctx = await getSessionPermissionContext();
    if (!canEditModule(moduleKey, ctx)) {
        throw new Error('Bu sayfada yalnızca görüntüleme yetkiniz var. Düzenleme veya kayıt yapamazsınız.');
    }
    return ctx;
}

export async function requireCollectionsFeature(
    featureKey: CollectionsFeatureKey,
    requireEditMode: boolean = true
) {
    const ctx = await getSessionPermissionContext();
    if (requireEditMode && !canEditModule('collections', ctx)) {
        throw new Error('Tahsilat & Kasa sayfasında düzenleme yetkiniz bulunmamaktadır.');
    }
    if (!resolveCollectionsFeature(featureKey, ctx)) {
        throw new Error('Bu tahsilat / kasa işlemi için yetkiniz bulunmamaktadır.');
    }
    return ctx;
}
