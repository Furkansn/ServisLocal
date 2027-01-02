'use client';

import { useState, useEffect } from 'react';
import { SessionProvider, useSession, signOut } from 'next-auth/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
    WEB_MODULES,
    canViewModule,
    type PermissionsMap,
} from '@/lib/permissions';

export default function TechnicianLayout({ children }: { children: React.ReactNode }) {
    return (
        <SessionProvider>
            <div className="mobile-layout">
                <MobileHeaderNav title="Atölye" icon="🔧" />
                <main className="mobile-content">{children}</main>
                <MobileBottomNav />
            </div>
        </SessionProvider>
    );
}

function getPermOpts(session: any) {
    const user = session?.user as any;
    return {
        roles: Array.isArray(user?.roles) ? user.roles : [],
        permissions: (user?.permissions as PermissionsMap | null) || null,
        canAccessWeb: user?.canAccessWeb,
        canAccessMobile: user?.canAccessMobile,
    };
}

function MobileHeaderNav({ title, icon }: { title: string; icon: string }) {
    const { data: session } = useSession();
    const pathname = usePathname();
    const [theme, setTheme] = useState('dark');

    useEffect(() => {
        const stored = localStorage.getItem('theme');
        if (stored === 'light') {
            document.documentElement.setAttribute('data-theme', 'light');
            setTheme('light');
        }
    }, []);

    // Remember last active mode (Atölye) for users with both Saha & Atölye access
    useEffect(() => {
        const uid = (session?.user as any)?.id;
        if (uid && pathname.startsWith('/technician')) {
            document.cookie = `sl_mode_${uid}=technician; path=/; max-age=31536000; SameSite=Lax`;
        }
    }, [session, pathname]);

    const toggleTheme = () => {
        if (theme === 'light') {
            document.documentElement.removeAttribute('data-theme');
            localStorage.setItem('theme', 'dark');
            setTheme('dark');
        } else {
            document.documentElement.setAttribute('data-theme', 'light');
            localStorage.setItem('theme', 'light');
            setTheme('light');
        }
    };

    const permOpts = getPermOpts(session);
    const hasService = canViewModule('service', permOpts);
    const hasTechnician = canViewModule('technician', permOpts);
    const firstWebModule = WEB_MODULES.find((m) => canViewModule(m.key, permOpts));
    const hasPanel = Boolean(firstWebModule);

    return (
        <header className="mobile-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', gap: '6px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                <span style={{ fontSize: '18px', lineHeight: 1 }}>{icon}</span>
                <h1 style={{ fontSize: '14px', fontWeight: 800, margin: 0, whiteSpace: 'nowrap' }}>{title}</h1>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
                <button
                    className="btn btn-ghost btn-xs"
                    onClick={toggleTheme}
                    style={{
                        fontSize: '14px',
                        padding: '4px 7px',
                        minHeight: '32px',
                        minWidth: '32px',
                        borderRadius: '16px',
                        border: '1px solid var(--border-primary)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                    }}
                    title={theme === 'light' ? 'Koyu Mod' : 'Aydınlık Mod'}
                >
                    {theme === 'light' ? '🌙' : '☀️'}
                </button>

                {(hasService || hasPanel) && (
                    <div style={{ display: 'flex', background: 'var(--bg-secondary)', padding: '2px', borderRadius: '18px', border: '1px solid var(--border-primary)', gap: '2px' }}>
                        {hasService && (
                            <Link
                                href="/service"
                                className={`btn btn-xs ${pathname.startsWith('/service') ? 'btn-primary' : 'btn-ghost'}`}
                                style={{ borderRadius: '16px', fontSize: '11px', padding: '4px 8px', minHeight: '28px', minWidth: 'auto', whiteSpace: 'nowrap' }}
                            >
                                🚚 Saha
                            </Link>
                        )}
                        {hasTechnician && (
                            <Link
                                href="/technician"
                                className={`btn btn-xs ${pathname.startsWith('/technician') ? 'btn-primary' : 'btn-ghost'}`}
                                style={{ borderRadius: '16px', fontSize: '11px', padding: '4px 8px', minHeight: '28px', minWidth: 'auto', whiteSpace: 'nowrap' }}
                            >
                                🔧 Atölye
                            </Link>
                        )}
                        {firstWebModule && (
                            <Link
                                href={firstWebModule.href}
                                className="btn btn-ghost btn-xs"
                                style={{ borderRadius: '16px', fontSize: '11px', padding: '4px 8px', minHeight: '28px', minWidth: 'auto', whiteSpace: 'nowrap' }}
                            >
                                📊 Panel
                            </Link>
                        )}
                    </div>
                )}

                <button
                    className="btn btn-ghost btn-sm"
                    style={{ padding: '4px 6px', minHeight: '32px', minWidth: '32px' }}
                    onClick={() => signOut({ callbackUrl: '/login' })}
                    title="Çıkış Yap"
                >
                    🚪
                </button>
            </div>
        </header>
    );
}

function MobileBottomNav() {
    const pathname = usePathname();

    const links = [
        { href: '/technician', label: 'Aktif Tamirler', icon: '🔧' },
        { href: '/technician/completed', label: 'Tamamlananlar', icon: '✅' },
        { href: '/technician/ne-takilir', label: 'Ne Takılır?', icon: '💡' },
    ];

    return (
        <nav className="mobile-bottom-nav">
            {links.map((link) => (
                <Link
                    key={link.href}
                    href={link.href}
                    className={`mobile-nav-item ${pathname === link.href ? 'active' : ''}`}
                >
                    <span>{link.icon}</span>
                    <span>{link.label}</span>
                </Link>
            ))}
        </nav>
    );
}
