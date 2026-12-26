import { Role } from '@prisma/client';
import type { PermissionLevel } from '@/lib/permissions';

// Extend NextAuth types
declare module 'next-auth' {
    interface User {
        id: string;
        roles: Role[];
        canAccessWeb?: boolean;
        canAccessMobile?: boolean;
        permissions?: Record<string, PermissionLevel> | null;
    }

    interface Session {
        user: {
            id: string;
            name: string;
            email: string;
            roles: Role[];
            canAccessWeb?: boolean;
            canAccessMobile?: boolean;
            permissions?: Record<string, PermissionLevel> | null;
        };
    }
}

declare module 'next-auth/jwt' {
    interface JWT {
        id: string;
        roles: Role[];
        canAccessWeb?: boolean;
        canAccessMobile?: boolean;
        permissions?: Record<string, PermissionLevel> | null;
        permSyncAt?: number;
    }
}
