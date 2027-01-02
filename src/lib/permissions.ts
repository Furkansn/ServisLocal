export type PermissionLevel = 'none' | 'view' | 'edit';
export type PermissionValue = boolean | PermissionLevel;
export type PermissionsMap = Record<string, PermissionValue>;

export interface AppModuleDefinition {
    key: string;
    label: string;
    href: string;
    icon: string;
    description: string;
    group: 'web' | 'mobile';
    section: 'main' | 'settings' | 'mobile';
    /** Modules that are inherently view-only (no write/edit actions) */
    viewOnlyModule?: boolean;
    /** Mobile-section module that is also accessible via desktop Web when canAccessWeb is enabled */
    allowOnWeb?: boolean;
}

export const ROLE_LABELS: Record<string, string> = {
    SUPER_ADMIN: 'Süper Admin (Tam Yetki)',
    COMPANY_ADMIN: 'Firma Admini',
    OPERATOR: 'Operatör',
    SERVICE_STAFF: 'Servis Personeli (Saha)',
    TECHNICIAN: 'Teknisyen (Atölye)',
};

export const ROLE_SHORT_LABELS: Record<string, string> = {
    SUPER_ADMIN: 'Süper Admin',
    COMPANY_ADMIN: 'Firma Admini',
    OPERATOR: 'Operatör',
    SERVICE_STAFF: 'Saha Servis',
    TECHNICIAN: 'Teknisyen',
};

export const APP_MODULES: AppModuleDefinition[] = [
    // ─── Web / Yönetim Paneli (Ana Menü) ───────────────────
    {
        key: 'dashboard',
        label: 'Dashboard',
        href: '/',
        icon: '📊',
        description: 'Genel özet, istatistik kartları ve son hareketler',
        group: 'web',
        section: 'main',
        viewOnlyModule: true,
    },
    {
        key: 'daily-planning',
        label: 'Günlük Planlama',
        href: '/daily-planning',
        icon: '📅',
        description: 'Servis alım/teslimat planı, personel atama ve sıralama',
        group: 'web',
        section: 'main',
    },
    {
        key: 'tickets',
        label: 'Tamir Fişleri',
        href: '/tickets',
        icon: '🔧',
        description: 'Fiş listesi, yeni fiş oluşturma, detay ve durum yönetimi',
        group: 'web',
        section: 'main',
    },
    {
        key: 'technician-operations',
        label: 'Teknisyen İşlemleri',
        href: '/technician-operations',
        icon: '🛠️',
        description: 'Atölyede yapılan işlemler, parça kullanımı ve fiyatlandırma',
        group: 'web',
        section: 'main',
    },
    {
        key: 'collections',
        label: 'Tahsilat & Kasa',
        href: '/collections',
        icon: '💰',
        description: 'Ödemeler, kasalar, giderler ve müdür kasa onayı',
        group: 'web',
        section: 'main',
    },
    {
        key: 'reports',
        label: 'Raporlar',
        href: '/reports',
        icon: '📈',
        description: 'Finansal analizler, ciro, kâr ve personel raporları',
        group: 'web',
        section: 'main',
    },
    {
        key: 'customers',
        label: 'Müşteri & Tamirci',
        href: '/customers',
        icon: '👥',
        description: 'Müşteri ve tamirci kayıtları, adres ve telefon bilgileri',
        group: 'web',
        section: 'main',
    },
    {
        key: 'ne-takilir',
        label: 'Ne Takılır?',
        href: '/ne-takilir',
        icon: '💡',
        description: 'TV model / yedek parça uyumluluk arama ve kayıtları',
        group: 'web',
        section: 'main',
    },
    {
        key: 'price-list',
        label: 'Fiyat Listesi',
        href: '/price-list',
        icon: '💵',
        description: 'Ekran ve LED fiyat tabloları ile güncel dolar kuru',
        group: 'web',
        section: 'main',
    },
    {
        key: 'tv-display',
        label: 'TV Ekranı',
        href: '/tv-display',
        icon: '📺',
        description: 'Atölye canlı iş takip TV bilgi ekranı',
        group: 'web',
        section: 'main',
        viewOnlyModule: true,
    },

    // ─── Web / Yönetim Paneli (Ayarlar) ────────────────────
    {
        key: 'products',
        label: 'Ürünler & Stok',
        href: '/products',
        icon: '📦',
        description: 'Yedek parça, aksesuar kataloğu ve stok yönetimi',
        group: 'web',
        section: 'settings',
    },
    {
        key: 'personnel',
        label: 'Personel & Yetkiler',
        href: '/personnel',
        icon: '👤',
        description: 'Kullanıcı hesapları, roller, web/mobil erişim ve yetkiler',
        group: 'web',
        section: 'settings',
    },
    {
        key: 'template-builder',
        label: 'Şablon Ayarları',
        href: '/template-builder',
        icon: '⚙️',
        description: 'A4 ve rulo servis fişi tasarım şablonu düzenleyici',
        group: 'web',
        section: 'settings',
    },

    // ─── Mobil / Saha & Atölye Ekranları ───────────────────
    {
        key: 'service',
        label: 'Saha Servis Paneli',
        href: '/service',
        icon: '🚚',
        description: 'Mobil saha alım/teslimat, harita, fotoğraf ve WhatsApp fiş',
        group: 'mobile',
        section: 'mobile',
    },
    {
        key: 'technician',
        label: 'Atölye Teknisyen Paneli',
        href: '/technician',
        icon: '🔧',
        description: 'Web ve mobil atölye aktif tamirler, parça takma ve tamamlananlar',
        group: 'mobile',
        section: 'mobile',
        allowOnWeb: true,
    },
];

export const WEB_MODULES = APP_MODULES.filter((m) => m.group === 'web');
export const MOBILE_MODULES = APP_MODULES.filter((m) => m.group === 'mobile');

export type CollectionsFeatureKey =
    | 'collections.manageExpenses'
    | 'collections.manageTransfers'
    | 'collections.manageAccounts'
    | 'collections.viewSettlements'
    | 'collections.viewUserReport'
    | 'collections.viewBalanceDetails'
    | 'collections.approvePayments'
    | 'collections.settleCash'
    | 'collections.exportExcel';

export interface CollectionsFeatureDefinition {
    key: CollectionsFeatureKey;
    label: string;
    description: string;
    icon: string;
    requiresEditMode?: boolean;
}

export const COLLECTIONS_FEATURES: CollectionsFeatureDefinition[] = [
    {
        key: 'collections.manageExpenses',
        label: 'Giderler & Harcama Ekle',
        description: 'Giderler sekmesini görme ve yeni gider/harcama ekleme',
        icon: '📉',
    },
    {
        key: 'collections.manageTransfers',
        label: 'Virman & Kasa Aktarımı',
        description: 'Hesaplar arası virman, Virmanlar sekmesi ve ödeme satırından 🔄 Aktar',
        icon: '🔄',
    },
    {
        key: 'collections.manageAccounts',
        label: 'Hesap Tanımları',
        description: 'Yeni kasa/banka hesabı ekleme, düzenleme ve pasife alma',
        icon: '⚙️',
        requiresEditMode: true,
    },
    {
        key: 'collections.viewSettlements',
        label: 'Sıfırlama & Çekim Geçmişi',
        description: 'Kasa Sıfırlama & Çekimler sekmesini görüntüleme',
        icon: '🏛️',
    },
    {
        key: 'collections.viewUserReport',
        label: 'Personel Bazlı Rapor',
        description: 'Tahsilatların personel bazlı özet ve detay sekmesini görme',
        icon: '👤',
    },
    {
        key: 'collections.viewBalanceDetails',
        label: 'Kasa Kartı Detay Kırılımları',
        description: 'Devir, aylık tahsilat, gider, virman ve onaylı/bekleyen kırılımları',
        icon: '💳',
    },
    {
        key: 'collections.approvePayments',
        label: 'Müdür Onayı (Zarf / Kasa)',
        description: 'Onay sütununu görme, nakit tahsilat onaylama ve onay kaldırma',
        icon: '✅',
        requiresEditMode: true,
    },
    {
        key: 'collections.settleCash',
        label: 'Kasayı Sıfırla / Teslim Al',
        description: 'Nakit kasa kartından parayı teslim alıp kasayı sıfırlama',
        icon: '🏦',
        requiresEditMode: true,
    },
    {
        key: 'collections.exportExcel',
        label: 'Excel Dışa Aktarma',
        description: 'Toplu Excel, aylık Excel ve personel detaylı Excel indirme',
        icon: '📊',
        requiresEditMode: true,
    },
];

const OPERATOR_DEFAULT_COLLECTIONS_FEATURES = new Set<CollectionsFeatureKey>([
    'collections.manageExpenses',
    'collections.manageTransfers',
    'collections.manageAccounts',
    'collections.viewSettlements',
    'collections.viewUserReport',
]);

export function getDefaultCollectionsFeatureForRoles(
    featureKey: CollectionsFeatureKey,
    roles?: string[] | null
): boolean {
    if (!Array.isArray(roles) || roles.length === 0) return false;
    if (roles.includes('SUPER_ADMIN') || roles.includes('COMPANY_ADMIN')) {
        return true;
    }
    if (roles.includes('OPERATOR')) {
        return OPERATOR_DEFAULT_COLLECTIONS_FEATURES.has(featureKey);
    }
    return false;
}

export function resolveCollectionsFeature(
    featureKey: CollectionsFeatureKey,
    opts: ModulePermissionOptions
): boolean {
    if (isSuperAdminRole(opts.roles)) return true;

    const baseLevel = resolveModuleLevel('collections', opts);
    if (baseLevel === 'none') return false;

    const def = COLLECTIONS_FEATURES.find((f) => f.key === featureKey);
    if (def?.requiresEditMode && baseLevel !== 'edit') {
        return false;
    }

    if (opts.permissions && opts.permissions[featureKey] !== undefined) {
        return normalizePermissionLevel(opts.permissions[featureKey]) !== 'none';
    }

    return getDefaultCollectionsFeatureForRoles(featureKey, opts.roles);
}

export function isSuperAdminRole(roles?: string[] | null): boolean {
    return Array.isArray(roles) && roles.includes('SUPER_ADMIN');
}

export function isCompanyAdminRole(roles?: string[] | null): boolean {
    return Array.isArray(roles) && (roles.includes('COMPANY_ADMIN') || roles.includes('SUPER_ADMIN'));
}

export function isOperatorOrAdminRole(roles?: string[] | null): boolean {
    return (
        Array.isArray(roles) &&
        (roles.includes('SUPER_ADMIN') || roles.includes('COMPANY_ADMIN') || roles.includes('OPERATOR'))
    );
}

const LEVEL_RANK: Record<PermissionLevel, number> = {
    none: 0,
    view: 1,
    edit: 2,
};

export function normalizePermissionLevel(
    raw: unknown,
    viewOnlyModule: boolean = false
): PermissionLevel {
    if (raw === 'edit' || raw === true) {
        return viewOnlyModule ? 'view' : 'edit';
    }
    if (raw === 'view') {
        return 'view';
    }
    return 'none';
}

export function normalizePermissionsMap(
    raw: Record<string, unknown> | null | undefined
): Record<string, PermissionLevel> {
    const result: Record<string, PermissionLevel> = {};
    if (!raw || typeof raw !== 'object') return result;

    const viewOnlyKeys = new Set(
        APP_MODULES.filter((m) => m.viewOnlyModule).map((m) => m.key)
    );

    for (const [key, val] of Object.entries(raw)) {
        if (
            val === 'none' ||
            val === 'view' ||
            val === 'edit' ||
            typeof val === 'boolean'
        ) {
            result[key] = normalizePermissionLevel(val, viewOnlyKeys.has(key));
        }
    }
    return result;
}

export function getDefaultPermissionLevelForRole(
    moduleKey: string,
    role: string
): PermissionLevel {
    const mod = APP_MODULES.find((m) => m.key === moduleKey);
    const viewOnly = Boolean(mod?.viewOnlyModule);

    if (role === 'SUPER_ADMIN' || role === 'COMPANY_ADMIN') {
        return viewOnly ? 'view' : 'edit';
    }

    if (role === 'OPERATOR') {
        if (mod?.group === 'web') {
            if (moduleKey === 'reports') return 'none';
            return viewOnly ? 'view' : 'edit';
        }
        return 'none';
    }

    if (role === 'SERVICE_STAFF') {
        if (moduleKey === 'service') return 'edit';
        return 'none';
    }

    if (role === 'TECHNICIAN') {
        if (moduleKey === 'technician') return 'edit';
        return 'none';
    }

    return 'none';
}

export function getDefaultPermissionLevelForRoles(
    moduleKey: string,
    roles?: string[] | null
): PermissionLevel {
    if (!Array.isArray(roles) || roles.length === 0) return 'none';
    let best: PermissionLevel = 'none';
    for (const r of roles) {
        const lvl = getDefaultPermissionLevelForRole(moduleKey, r);
        if (LEVEL_RANK[lvl] > LEVEL_RANK[best]) {
            best = lvl;
        }
    }
    return best;
}

export function buildRoleDefaultLevels(roles: string[]): Record<string, PermissionLevel> {
    const map: Record<string, PermissionLevel> = {};
    for (const m of APP_MODULES) {
        map[m.key] = getDefaultPermissionLevelForRoles(m.key, roles);
    }
    for (const f of COLLECTIONS_FEATURES) {
        map[f.key] = getDefaultCollectionsFeatureForRoles(f.key, roles) ? 'edit' : 'none';
    }
    return map;
}

export interface ModulePermissionOptions {
    roles?: string[] | null;
    permissions?: PermissionsMap | null;
    canAccessWeb?: boolean | null;
    canAccessMobile?: boolean | null;
}

export function resolveModuleLevel(
    moduleKey: string,
    opts: ModulePermissionOptions
): PermissionLevel {
    const { roles, permissions, canAccessWeb, canAccessMobile } = opts;
    const mod = APP_MODULES.find((m) => m.key === moduleKey);
    const viewOnly = Boolean(mod?.viewOnlyModule);

    // Super Admin ALWAYS has full unrestricted access
    if (isSuperAdminRole(roles)) {
        return viewOnly ? 'view' : 'edit';
    }

    // Platform access gates
    if (mod?.group === 'web' && canAccessWeb === false) {
        return 'none';
    }
    if (mod?.group === 'mobile') {
        const allowedViaWeb = Boolean(mod.allowOnWeb) && canAccessWeb !== false;
        if (canAccessMobile === false && !allowedViaWeb) {
            return 'none';
        }
    }

    // Explicit per-user permission overrides role defaults
    if (permissions && permissions[moduleKey] !== undefined) {
        return normalizePermissionLevel(permissions[moduleKey], viewOnly);
    }

    // Fallback to role defaults
    return getDefaultPermissionLevelForRoles(moduleKey, roles);
}

export function canViewModule(
    moduleKey: string,
    opts: ModulePermissionOptions
): boolean {
    return resolveModuleLevel(moduleKey, opts) !== 'none';
}

export function canEditModule(
    moduleKey: string,
    opts: ModulePermissionOptions
): boolean {
    return resolveModuleLevel(moduleKey, opts) === 'edit';
}

export function getModuleKeyForPathname(pathname: string): string | null {
    if (pathname === '/') return 'dashboard';
    if (pathname.startsWith('/daily-planning')) return 'daily-planning';
    if (pathname.startsWith('/tickets')) return 'tickets';
    if (pathname.startsWith('/technician-operations')) return 'technician-operations';
    if (pathname.startsWith('/collections')) return 'collections';
    if (pathname.startsWith('/reports')) return 'reports';
    if (pathname.startsWith('/customers') || pathname.startsWith('/repairers')) return 'customers';
    if (pathname.startsWith('/ne-takilir')) return 'ne-takilir';
    if (pathname.startsWith('/price-list')) return 'price-list';
    if (pathname.startsWith('/tv-display')) return 'tv-display';
    if (pathname.startsWith('/products')) return 'products';
    if (pathname.startsWith('/personnel')) return 'personnel';
    if (pathname.startsWith('/template-builder')) return 'template-builder';
    if (pathname === '/service' || pathname.startsWith('/service/')) return 'service';
    if (pathname === '/technician' || pathname.startsWith('/technician/')) return 'technician';
    return null;
}

export function getFirstAllowedPath(
    opts: ModulePermissionOptions,
    preferMobile: boolean = false,
    preferredMobileMode?: 'service' | 'technician' | string | null
): string | null {
    const orderedMobile =
        preferredMobileMode === 'technician'
            ? [...MOBILE_MODULES].sort((a, b) => (a.key === 'technician' ? -1 : b.key === 'technician' ? 1 : 0))
            : preferredMobileMode === 'service'
            ? [...MOBILE_MODULES].sort((a, b) => (a.key === 'service' ? -1 : b.key === 'service' ? 1 : 0))
            : MOBILE_MODULES;

    const ordered = preferMobile
        ? [...orderedMobile, ...WEB_MODULES]
        : [...WEB_MODULES, ...orderedMobile];

    for (const mod of ordered) {
        if (canViewModule(mod.key, opts)) {
            return mod.href;
        }
    }
    return null;
}

export function isMobileUserAgent(userAgent?: string | null): boolean {
    if (!userAgent) return false;
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(userAgent);
}
