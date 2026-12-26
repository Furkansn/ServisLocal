'use client';

import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { signOut, useSession } from 'next-auth/react';
import { PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import {
    APP_MODULES,
    ROLE_SHORT_LABELS,
    canViewModule,
    type PermissionsMap,
} from '@/lib/permissions';

interface SidebarProps {
    mobileOpen?: boolean;
    onCloseMobile?: () => void;
}

export default function Sidebar({ mobileOpen = false, onCloseMobile }: SidebarProps) {
    const pathname = usePathname();
    const { data: session } = useSession();
    const [isCollapsed, setIsCollapsed] = useState(false);

    useEffect(() => {
        const stored = localStorage.getItem('sidebar_collapsed');
        if (stored === 'true') {
            setIsCollapsed(true);
            document.documentElement.style.setProperty('--sidebar-actual-width', '72px');
        }
    }, []);

    const toggleCollapse = () => {
        const next = !isCollapsed;
        setIsCollapsed(next);
        localStorage.setItem('sidebar_collapsed', String(next));
        document.documentElement.style.setProperty('--sidebar-actual-width', next ? '72px' : '260px');
    };

    const user = session?.user as any;
    const userName = session?.user?.name || 'Kullanıcı';
    const userRoles: string[] = Array.isArray(user?.roles) ? user.roles : [];
    const permOpts = {
        roles: userRoles,
        permissions: (user?.permissions as PermissionsMap | null) || null,
        canAccessWeb: user?.canAccessWeb,
        canAccessMobile: user?.canAccessMobile,
    };

    const roleDisplay = userRoles.map((r: string) => ROLE_SHORT_LABELS[r] || r).join(', ');
    const initials = userName
        .split(' ')
        .map((n: string) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);

    const mainLinks = APP_MODULES.filter(
        (m) => m.section === 'main' && canViewModule(m.key, permOpts)
    );
    const settingsLinks = APP_MODULES.filter(
        (m) => m.section === 'settings' && canViewModule(m.key, permOpts)
    );
    const mobileLinks = APP_MODULES.filter(
        (m) => m.section === 'mobile' && canViewModule(m.key, permOpts)
    );

    const isLinkActive = (href: string) => {
        if (href === '/') return pathname === '/';
        if (href === '/customers') {
            return pathname.startsWith('/customers') || pathname.startsWith('/repairers');
        }
        return pathname.startsWith(href);
    };

    return (
        <>
            {mobileOpen && (
                <div
                    className="sidebar-mobile-overlay"
                    onClick={onCloseMobile}
                    aria-hidden="true"
                />
            )}

            <aside className={`app-sidebar ${isCollapsed ? 'collapsed' : ''} ${mobileOpen ? 'open' : ''}`}>
                {/* Logo */}
                <div className="sidebar-logo">
                    <div className="sidebar-logo-icon">🔧</div>
                    <h1>ServisLocal</h1>
                    <button
                        className="sidebar-toggle-btn sidebar-desktop-only"
                        onClick={toggleCollapse}
                        title={isCollapsed ? 'Menüyü Genişlet' : 'Menüyü Daralt'}
                    >
                        {isCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
                    </button>
                    <button
                        className="sidebar-toggle-btn sidebar-mobile-only"
                        onClick={onCloseMobile}
                        title="Menüyü Kapat"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Navigation */}
                <nav className="sidebar-nav">
                    {mainLinks.length > 0 && (
                        <>
                            <div className="sidebar-section-label">Ana Menü</div>
                            {mainLinks.map((link) => (
                                <Link
                                    key={link.key}
                                    href={link.href}
                                    onClick={onCloseMobile}
                                    title={isCollapsed ? link.label : undefined}
                                    className={`sidebar-link ${isLinkActive(link.href) ? 'active' : ''}`}
                                >
                                    <span className="sidebar-link-icon">{link.icon}</span>
                                    <span className="sidebar-link-text">{link.label}</span>
                                </Link>
                            ))}
                        </>
                    )}

                    {settingsLinks.length > 0 && (
                        <>
                            <div className="sidebar-section-label" style={{ marginTop: '16px' }}>
                                Ayarlar
                            </div>
                            {settingsLinks.map((link) => (
                                <Link
                                    key={link.key}
                                    href={link.href}
                                    onClick={onCloseMobile}
                                    title={isCollapsed ? link.label : undefined}
                                    className={`sidebar-link ${isLinkActive(link.href) ? 'active' : ''}`}
                                >
                                    <span className="sidebar-link-icon">{link.icon}</span>
                                    <span className="sidebar-link-text">{link.label}</span>
                                </Link>
                            ))}
                        </>
                    )}

                    {mobileLinks.length > 0 && (
                        <>
                            <div className="sidebar-section-label" style={{ marginTop: '16px' }}>
                                Mobil / Saha
                            </div>
                            {mobileLinks.map((link) => (
                                <Link
                                    key={link.key}
                                    href={link.href}
                                    onClick={onCloseMobile}
                                    title={isCollapsed ? link.label : undefined}
                                    className={`sidebar-link ${isLinkActive(link.href) ? 'active' : ''}`}
                                >
                                    <span className="sidebar-link-icon">{link.icon}</span>
                                    <span className="sidebar-link-text">{link.label}</span>
                                </Link>
                            ))}
                        </>
                    )}
                </nav>

                {/* User */}
                <div className="sidebar-user">
                    <div className="sidebar-user-avatar">{initials}</div>
                    <div className="sidebar-user-info">
                        <div className="sidebar-user-name">{userName}</div>
                        <div className="sidebar-user-role">{roleDisplay}</div>
                    </div>
                    <button
                        className="btn btn-ghost btn-icon btn-sm"
                        onClick={() => signOut({ callbackUrl: '/login' })}
                        title="Çıkış Yap"
                        style={{ fontSize: '16px' }}
                    >
                        🚪
                    </button>
                </div>
            </aside>
        </>
    );
}
