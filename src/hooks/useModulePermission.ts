'use client';

import { useSession } from 'next-auth/react';
import {
    isCompanyAdminRole,
    isSuperAdminRole,
    resolveCollectionsFeature,
    resolveModuleLevel,
    type CollectionsFeatureKey,
    type PermissionLevel,
    type PermissionsMap,
} from '@/lib/permissions';

export function useModulePermission(moduleKey: string): {
    level: PermissionLevel;
    canView: boolean;
    canEdit: boolean;
    isReadOnly: boolean;
    isLoading: boolean;
    isSuperAdmin: boolean;
    isCompanyAdmin: boolean;
} {
    const { data: session, status } = useSession();

    if (status === 'loading' || !session?.user) {
        return {
            level: 'none',
            canView: false,
            canEdit: false,
            isReadOnly: false,
            isLoading: status === 'loading',
            isSuperAdmin: false,
            isCompanyAdmin: false,
        };
    }

    const user = session.user as any;
    const roles: string[] = Array.isArray(user.roles) ? user.roles : [];
    const level = resolveModuleLevel(moduleKey, {
        roles,
        permissions: user.permissions as PermissionsMap | null | undefined,
        canAccessWeb: user.canAccessWeb,
        canAccessMobile: user.canAccessMobile,
    });

    return {
        level,
        canView: level !== 'none',
        canEdit: level === 'edit',
        isReadOnly: level === 'view',
        isLoading: false,
        isSuperAdmin: isSuperAdminRole(roles),
        isCompanyAdmin: isCompanyAdminRole(roles),
    };
}

export function useCollectionsPermissions() {
    const { data: session, status } = useSession();

    const user = session?.user as any;
    const roles: string[] = Array.isArray(user?.roles) ? user.roles : [];
    const opts = {
        roles,
        permissions: (user?.permissions as PermissionsMap | null) || null,
        canAccessWeb: user?.canAccessWeb,
        canAccessMobile: user?.canAccessMobile,
    };

    const baseLevel =
        status === 'loading' || !session?.user
            ? 'none'
            : resolveModuleLevel('collections', opts);
    const canEdit = baseLevel === 'edit';
    const isReadOnly = baseLevel === 'view';

    const hasFeature = (key: CollectionsFeatureKey) =>
        status !== 'loading' && Boolean(session?.user) && resolveCollectionsFeature(key, opts);

    return {
        isLoading: status === 'loading',
        canView: baseLevel !== 'none',
        canEdit,
        isReadOnly,
        canManageExpenses: hasFeature('collections.manageExpenses'),
        canAddExpense: canEdit && hasFeature('collections.manageExpenses'),
        canManageTransfers: hasFeature('collections.manageTransfers'),
        canCreateTransfer: canEdit && hasFeature('collections.manageTransfers'),
        canManageAccounts: canEdit && hasFeature('collections.manageAccounts'),
        canViewSettlements: hasFeature('collections.viewSettlements'),
        canViewUserReport: hasFeature('collections.viewUserReport'),
        canViewBalanceDetails: hasFeature('collections.viewBalanceDetails'),
        canApprovePayments: canEdit && hasFeature('collections.approvePayments'),
        canSettleCash: canEdit && hasFeature('collections.settleCash'),
        canExportExcel: canEdit && hasFeature('collections.exportExcel'),
    };
}
