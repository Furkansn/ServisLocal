'use client';

import { useSession } from 'next-auth/react';
import {
    isCompanyAdminRole,
    isSuperAdminRole,
    resolveModuleLevel,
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
