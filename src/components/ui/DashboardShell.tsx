'use client';

import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import Sidebar from '@/components/ui/Sidebar';
import Navbar from '@/components/ui/Navbar';
import { ReadOnlyBanner } from '@/components/ui/ReadOnlyBanner';
import {
    APP_MODULES,
    getModuleKeyForPathname,
    resolveModuleLevel,
    type PermissionsMap,
} from '@/lib/permissions';

export default function DashboardShell({ children }: { children: React.ReactNode }) {
    const [mobileOpen, setMobileOpen] = useState(false);
    const pathname = usePathname();
    const { data: session } = useSession();

    // Automatically close mobile drawer on route change
    useEffect(() => {
        setMobileOpen(false);
    }, [pathname]);

    const user = session?.user as any;
    const moduleKey = getModuleKeyForPathname(pathname);
    const currentMod = moduleKey ? APP_MODULES.find((m) => m.key === moduleKey) : null;
    const isReadOnly =
        Boolean(session?.user) &&
        Boolean(currentMod) &&
        !currentMod?.viewOnlyModule &&
        resolveModuleLevel(currentMod!.key, {
            roles: Array.isArray(user?.roles) ? user.roles : [],
            permissions: (user?.permissions as PermissionsMap | null) || null,
            canAccessWeb: user?.canAccessWeb,
            canAccessMobile: user?.canAccessMobile,
        }) === 'view';

    return (
        <div className="app-layout">
            <Sidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />
            <main className="app-main">
                <Navbar onOpenMobileMenu={() => setMobileOpen(true)} />
                <div className="app-content">
                    {isReadOnly && <ReadOnlyBanner moduleLabel={currentMod?.label} />}
                    {children}
                </div>
            </main>
        </div>
    );
}
