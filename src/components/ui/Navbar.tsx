'use client';

import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { Menu } from 'lucide-react';
import { canViewModule, type PermissionsMap } from '@/lib/permissions';

interface NavbarProps {
    onOpenMobileMenu?: () => void;
}

export default function Navbar({ onOpenMobileMenu }: NavbarProps) {
    const pathname = usePathname();
    const { data: session } = useSession();
    const [theme, setTheme] = useState('dark');

    useEffect(() => {
        const stored = localStorage.getItem('theme');
        if (stored === 'light') {
            document.documentElement.setAttribute('data-theme', 'light');
            setTheme('light');
        }
    }, []);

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

    const user = session?.user as any;
    const permOpts = {
        roles: Array.isArray(user?.roles) ? user.roles : [],
        permissions: (user?.permissions as PermissionsMap | null) || null,
        canAccessWeb: user?.canAccessWeb,
        canAccessMobile: user?.canAccessMobile,
    };

    const canService = canViewModule('service', permOpts);
    const canTech = canViewModule('technician', permOpts);

    const getPageTitle = () => {
        const routes: Record<string, string> = {
            '/': 'Dashboard',
            '/daily-planning': 'Günlük Planlama',
            '/tickets': 'Tamir Fişleri',
            '/tickets/new': 'Yeni Tamir Fişi',
            '/technician-operations': 'Teknisyen İşlemleri',
            '/collections': 'Tahsilat & Kasa',
            '/reports': 'Raporlar',
            '/customers': 'Müşteri & Tamirci',
            '/repairers': 'Müşteri & Tamirci',
            '/ne-takilir': 'Ne Takılır?',
            '/price-list': 'Fiyat Listesi',
            '/products': 'Ürünler & Stok',
            '/personnel': 'Personel & Yetkiler',
            '/template-builder': 'Şablon Ayarları',
            '/tv-display': '📺 Cihaz Takip TV',
        };
        if (pathname.startsWith('/tickets/') && pathname !== '/tickets/new') {
            return pathname.endsWith('/edit') ? 'Fiş Düzenle' : 'Fiş Detayı';
        }
        if (pathname.startsWith('/customers/')) return 'Müşteri Detayı';
        if (pathname.startsWith('/repairers/')) return 'Tamirci Detayı';

        return routes[pathname] || 'ServisLocal';
    };

    return (
        <header className="app-navbar">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <button
                    type="button"
                    className="btn btn-ghost btn-icon btn-sm mobile-menu-trigger"
                    onClick={onOpenMobileMenu}
                    aria-label="Menüyü Aç"
                    title="Menüyü Aç"
                >
                    <Menu size={20} />
                </button>
                <h2
                    style={{
                        fontSize: 'var(--font-size-lg)',
                        fontWeight: 700,
                        color: 'var(--text-primary)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                    }}
                >
                    {getPageTitle()}
                </h2>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginLeft: 'auto' }}>
                {canService && (
                    <Link
                        href="/service"
                        className="btn btn-ghost btn-sm navbar-quick-link"
                        style={{
                            fontSize: '12px',
                            border: '1px solid var(--border-primary)',
                            padding: '4px 10px',
                        }}
                        title="Saha Servis Görünümü"
                    >
                        🚚 <span className="navbar-quick-label">Saha</span>
                    </Link>
                )}
                {canTech && (
                    <Link
                        href="/technician"
                        className="btn btn-ghost btn-sm navbar-quick-link"
                        style={{
                            fontSize: '12px',
                            border: '1px solid var(--border-primary)',
                            padding: '4px 10px',
                        }}
                        title="Atölye Teknisyen Görünümü"
                    >
                        🔧 <span className="navbar-quick-label">Atölye</span>
                    </Link>
                )}
                <button
                    className="btn btn-ghost btn-sm"
                    onClick={toggleTheme}
                    title={theme === 'light' ? 'Koyu Mod' : 'Aydınlık Mod'}
                >
                    {theme === 'light' ? '🌙' : '☀️'}
                </button>
                <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => window.location.reload()}
                    title="Yenile"
                >
                    🔄
                </button>
            </div>
        </header>
    );
}
