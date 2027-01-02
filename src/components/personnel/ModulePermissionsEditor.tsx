'use client';

import { Ban, Eye, Pencil, Globe, Smartphone, RotateCcw, Wallet } from 'lucide-react';
import {
    WEB_MODULES,
    MOBILE_MODULES,
    COLLECTIONS_FEATURES,
    buildRoleDefaultLevels,
    getDefaultCollectionsFeatureForRoles,
    normalizePermissionLevel,
    type AppModuleDefinition,
    type CollectionsFeatureKey,
    type PermissionLevel,
} from '@/lib/permissions';

interface ModulePermissionsEditorProps {
    roles: string[];
    canAccessWeb: boolean;
    canAccessMobile: boolean;
    value: Record<string, PermissionLevel>;
    onChange: (next: Record<string, PermissionLevel>) => void;
    disabled?: boolean;
}

export function ModulePermissionsEditor({
    roles,
    canAccessWeb,
    canAccessMobile,
    value,
    onChange,
    disabled = false,
}: ModulePermissionsEditorProps) {
    const setGroupAll = (modules: AppModuleDefinition[], level: PermissionLevel) => {
        if (disabled) return;
        const next = { ...value };
        for (const m of modules) {
            next[m.key] = level === 'edit' && m.viewOnlyModule ? 'view' : level;
        }
        onChange(next);
    };

    const setAll = (level: PermissionLevel) => {
        if (disabled) return;
        const next = { ...value };
        const targets = [
            ...(canAccessWeb ? WEB_MODULES : []),
            ...(canAccessMobile
                ? MOBILE_MODULES
                : canAccessWeb
                    ? MOBILE_MODULES.filter((m) => m.allowOnWeb)
                    : []),
        ];
        for (const m of targets) {
            next[m.key] = level === 'edit' && m.viewOnlyModule ? 'view' : level;
        }
        onChange(next);
    };

    const resetToRoleDefaults = () => {
        if (disabled) return;
        onChange(buildRoleDefaultLevels(roles));
    };

    const collectionsLevel = normalizePermissionLevel(value['collections'], false);
    const showCollectionsSubPanel = canAccessWeb && collectionsLevel !== 'none';

    const isCollectionFeatureOn = (key: CollectionsFeatureKey): boolean => {
        if (value[key] !== undefined) {
            return normalizePermissionLevel(value[key]) !== 'none';
        }
        return getDefaultCollectionsFeatureForRoles(key, roles);
    };

    const toggleCollectionFeature = (key: CollectionsFeatureKey) => {
        if (disabled) return;
        const current = isCollectionFeatureOn(key);
        onChange({ ...value, [key]: current ? 'none' : 'edit' });
    };

    const setAllCollectionFeatures = (enabled: boolean) => {
        if (disabled) return;
        const next = { ...value };
        for (const f of COLLECTIONS_FEATURES) {
            next[f.key] = enabled ? 'edit' : 'none';
        }
        onChange(next);
    };

    const resetCollectionFeaturesToRole = () => {
        if (disabled) return;
        const next = { ...value };
        for (const f of COLLECTIONS_FEATURES) {
            next[f.key] = getDefaultCollectionsFeatureForRoles(f.key, roles) ? 'edit' : 'none';
        }
        onChange(next);
    };

    const renderModuleCard = (mod: AppModuleDefinition) => {
        const level = normalizePermissionLevel(value[mod.key], mod.viewOnlyModule);

        const cardBg =
            level === 'edit'
                ? 'rgba(16, 185, 129, 0.07)'
                : level === 'view'
                    ? 'rgba(14, 165, 233, 0.08)'
                    : 'var(--bg-secondary)';

        const cardBorder =
            level === 'edit'
                ? 'rgba(16, 185, 129, 0.4)'
                : level === 'view'
                    ? 'rgba(14, 165, 233, 0.4)'
                    : 'var(--border-primary)';

        return (
            <div
                key={mod.key}
                style={{
                    padding: '10px',
                    borderRadius: '10px',
                    border: `1px solid ${cardBorder}`,
                    background: cardBg,
                    opacity: level === 'none' ? 0.8 : 1,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '10px',
                    transition: 'all 150ms ease',
                }}
            >
                <div style={{ minWidth: 0 }}>
                    <div
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            fontSize: '12.5px',
                            fontWeight: 700,
                            color: 'var(--text-primary)',
                            marginBottom: '2px',
                        }}
                    >
                        <span>{mod.icon}</span>
                        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {mod.label}
                        </span>
                    </div>
                    <p
                        style={{
                            fontSize: '11px',
                            color: 'var(--text-tertiary)',
                            margin: 0,
                            lineHeight: 1.35,
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                        }}
                        title={mod.description}
                    >
                        {mod.description}
                    </p>
                </div>

                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: mod.viewOnlyModule ? '1fr 2fr' : '1fr 1fr 1fr',
                        gap: '4px',
                        padding: '3px',
                        borderRadius: '7px',
                        background: 'var(--bg-tertiary)',
                        border: '1px solid var(--border-primary)',
                    }}
                >
                    <button
                        type="button"
                        disabled={disabled}
                        onClick={() => onChange({ ...value, [mod.key]: 'none' })}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '3px',
                            padding: '5px 4px',
                            borderRadius: '5px',
                            border: 'none',
                            fontSize: '10.5px',
                            fontWeight: 600,
                            cursor: disabled ? 'not-allowed' : 'pointer',
                            background: level === 'none' ? '#475569' : 'transparent',
                            color: level === 'none' ? '#ffffff' : 'var(--text-secondary)',
                            transition: 'all 120ms ease',
                        }}
                    >
                        <Ban size={11} />
                        <span>Kapalı</span>
                    </button>

                    <button
                        type="button"
                        disabled={disabled}
                        onClick={() => onChange({ ...value, [mod.key]: 'view' })}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '3px',
                            padding: '5px 4px',
                            borderRadius: '5px',
                            border: 'none',
                            fontSize: '10.5px',
                            fontWeight: 600,
                            cursor: disabled ? 'not-allowed' : 'pointer',
                            background: level === 'view' ? '#0284c7' : 'transparent',
                            color: level === 'view' ? '#ffffff' : 'var(--text-secondary)',
                            transition: 'all 120ms ease',
                        }}
                    >
                        <Eye size={11} />
                        <span>Görüntüle</span>
                    </button>

                    {!mod.viewOnlyModule && (
                        <button
                            type="button"
                            disabled={disabled}
                            onClick={() => onChange({ ...value, [mod.key]: 'edit' })}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '3px',
                                padding: '5px 4px',
                                borderRadius: '5px',
                                border: 'none',
                                fontSize: '10.5px',
                                fontWeight: 600,
                                cursor: disabled ? 'not-allowed' : 'pointer',
                                background: level === 'edit' ? '#059669' : 'transparent',
                                color: level === 'edit' ? '#ffffff' : 'var(--text-secondary)',
                                transition: 'all 120ms ease',
                            }}
                        >
                            <Pencil size={11} />
                            <span>Düzenle</span>
                        </button>
                    )}
                </div>
            </div>
        );
    };

    return (
        <div style={{ paddingTop: '14px', borderTop: '1px solid var(--border-primary)', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Top Toolbar */}
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <div>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
                        Modül & Sayfa Erişim Yetkileri
                    </div>
                    <div style={{ fontSize: '11.5px', color: 'var(--text-tertiary)' }}>
                        Her sayfa için Kapalı, Sadece Görüntüle (salt okunur) veya Düzenle seçin
                    </div>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    <button
                        type="button"
                        disabled={disabled}
                        className="btn btn-ghost btn-sm"
                        onClick={() => setAll('edit')}
                        style={{
                            fontSize: '11px',
                            padding: '4px 9px',
                            minHeight: '30px',
                            border: '1px solid rgba(16, 185, 129, 0.35)',
                            color: '#10b981',
                        }}
                    >
                        Tümünü Düzenle
                    </button>
                    <button
                        type="button"
                        disabled={disabled}
                        className="btn btn-ghost btn-sm"
                        onClick={() => setAll('view')}
                        style={{
                            fontSize: '11px',
                            padding: '4px 9px',
                            minHeight: '30px',
                            border: '1px solid rgba(14, 165, 233, 0.35)',
                            color: '#0ea5e9',
                        }}
                    >
                        Tümünü Salt Okunur
                    </button>
                    <button
                        type="button"
                        disabled={disabled}
                        className="btn btn-ghost btn-sm"
                        onClick={() => setAll('none')}
                        style={{
                            fontSize: '11px',
                            padding: '4px 9px',
                            minHeight: '30px',
                            border: '1px solid var(--border-primary)',
                            color: 'var(--text-secondary)',
                        }}
                    >
                        Tümünü Kapat
                    </button>
                    <button
                        type="button"
                        disabled={disabled}
                        className="btn btn-ghost btn-sm"
                        onClick={resetToRoleDefaults}
                        style={{
                            fontSize: '11px',
                            padding: '4px 9px',
                            minHeight: '30px',
                            color: 'var(--text-secondary)',
                        }}
                        title="Seçili rollere göre varsayılan yetkilere dön"
                    >
                        <RotateCcw size={12} /> Role Sıfırla
                    </button>
                </div>
            </div>

            {/* Web / Dashboard Modules */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: '#3b82f6' }}>
                        <Globe size={14} />
                        <span>Web / Yönetim Paneli Sayfaları ({WEB_MODULES.length})</span>
                    </div>
                    {canAccessWeb && (
                        <button
                            type="button"
                            disabled={disabled}
                            onClick={() => setGroupAll(WEB_MODULES, 'none')}
                            style={{
                                background: 'none',
                                border: 'none',
                                fontSize: '11px',
                                color: 'var(--text-tertiary)',
                                cursor: disabled ? 'not-allowed' : 'pointer',
                                textDecoration: 'underline',
                            }}
                        >
                            Web Modüllerini Kapat
                        </button>
                    )}
                </div>

                {canAccessWeb ? (
                    <div className="perm-grid">
                        {WEB_MODULES.map(renderModuleCard)}
                    </div>
                ) : (
                    <div
                        style={{
                            padding: '12px 14px',
                            borderRadius: '8px',
                            background: 'var(--bg-secondary)',
                            border: '1px dashed var(--border-primary)',
                            fontSize: '12px',
                            color: 'var(--text-tertiary)',
                        }}
                    >
                        🔒 <strong>Web Erişimi Kapalı:</strong> Bu kullanıcı masaüstü tarayıcıdan veya yönetim paneli sayfalarından giriş yapamaz. Web sayfalarını açmak için yukarıdan &quot;Web Erişimi&quot;ni açın.
                    </div>
                )}
            </div>

            {/* Granular Collections & Cash Sub-Permissions */}
            {showCollectionsSubPanel && (
                <div
                    style={{
                        padding: '12px',
                        borderRadius: '10px',
                        background: 'var(--bg-secondary)',
                        border: '1px solid rgba(245, 158, 11, 0.35)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px',
                    }}
                >
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <div>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', fontWeight: 700, color: '#f59e0b' }}>
                                <Wallet size={14} />
                                <span>Tahsilat & Kasa Detay Yetkileri</span>
                            </div>
                            <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginTop: '2px' }}>
                                Bu kullanıcının Tahsilat & Kasa sayfasında hangi sekme ve işlemleri kullanabileceğini seçin
                                {collectionsLevel === 'view' ? ' (Salt Okunur modda ekleme/onay/sıfırlama kapalı kalır)' : ''}
                            </div>
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                            <button
                                type="button"
                                disabled={disabled}
                                className="btn btn-ghost btn-sm"
                                onClick={() => setAllCollectionFeatures(true)}
                                style={{ fontSize: '10.5px', padding: '3px 8px', minHeight: '26px', border: '1px solid rgba(16, 185, 129, 0.35)', color: '#10b981' }}
                            >
                                Tümünü Aç
                            </button>
                            <button
                                type="button"
                                disabled={disabled}
                                className="btn btn-ghost btn-sm"
                                onClick={() => setAllCollectionFeatures(false)}
                                style={{ fontSize: '10.5px', padding: '3px 8px', minHeight: '26px', border: '1px solid var(--border-primary)', color: 'var(--text-secondary)' }}
                            >
                                Tümünü Kapat
                            </button>
                            <button
                                type="button"
                                disabled={disabled}
                                className="btn btn-ghost btn-sm"
                                onClick={resetCollectionFeaturesToRole}
                                style={{ fontSize: '10.5px', padding: '3px 8px', minHeight: '26px', color: 'var(--text-secondary)' }}
                            >
                                Varsayılana Dön
                            </button>
                        </div>
                    </div>

                    <div className="perm-grid">
                        {COLLECTIONS_FEATURES.map((feat) => {
                            const active = isCollectionFeatureOn(feat.key);
                            const blockedByReadOnly = collectionsLevel === 'view' && feat.requiresEditMode;

                            return (
                                <label
                                    key={feat.key}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'flex-start',
                                        gap: '8px',
                                        padding: '9px 10px',
                                        borderRadius: '8px',
                                        border: active && !blockedByReadOnly
                                            ? '1px solid rgba(245, 158, 11, 0.45)'
                                            : '1px solid var(--border-primary)',
                                        background: active && !blockedByReadOnly
                                            ? 'rgba(245, 158, 11, 0.08)'
                                            : 'var(--bg-tertiary)',
                                        opacity: blockedByReadOnly ? 0.55 : active ? 1 : 0.78,
                                        cursor: disabled || blockedByReadOnly ? 'not-allowed' : 'pointer',
                                        transition: 'all 140ms ease',
                                    }}
                                >
                                    <input
                                        type="checkbox"
                                        className="form-checkbox"
                                        checked={active && !blockedByReadOnly}
                                        disabled={disabled || blockedByReadOnly}
                                        onChange={() => toggleCollectionFeature(feat.key)}
                                        style={{ marginTop: '2px' }}
                                    />
                                    <div style={{ minWidth: 0 }}>
                                        <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                            {feat.icon} {feat.label}
                                        </div>
                                        <div style={{ fontSize: '10.5px', color: 'var(--text-tertiary)', lineHeight: 1.3, marginTop: '2px' }}>
                                            {feat.description}
                                        </div>
                                    </div>
                                </label>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Mobile / Field & Workshop Screens */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: '#10b981' }}>
                        <Smartphone size={14} />
                        <span>Mobil / Saha &amp; Atölye Ekranları ({MOBILE_MODULES.length})</span>
                    </div>
                </div>

                {canAccessMobile ? (
                    <div className="perm-grid">
                        {MOBILE_MODULES.map(renderModuleCard)}
                    </div>
                ) : canAccessWeb ? (
                    <>
                        <div className="perm-grid">
                            {MOBILE_MODULES.filter((m) => m.allowOnWeb).map(renderModuleCard)}
                        </div>
                        <div
                            style={{
                                padding: '10px 12px',
                                borderRadius: '8px',
                                background: 'var(--bg-secondary)',
                                border: '1px dashed var(--border-primary)',
                                fontSize: '11.5px',
                                color: 'var(--text-tertiary)',
                            }}
                        >
                            ℹ️ <strong>Mobil Erişimi Kapalı:</strong> Telefon tarayıcısından giriş ve Saha Servis Paneli kapalıdır; ancak <strong>Atölye Teknisyen Paneli (/technician)</strong> Web üzerinden erişilebilir.
                        </div>
                    </>
                ) : (
                    <div
                        style={{
                            padding: '12px 14px',
                            borderRadius: '8px',
                            background: 'var(--bg-secondary)',
                            border: '1px dashed var(--border-primary)',
                            fontSize: '12px',
                            color: 'var(--text-tertiary)',
                        }}
                    >
                        🔒 <strong>Web ve Mobil Erişimi Kapalı:</strong> Bu kullanıcı hiçbir ekrandan giriş yapamaz.
                    </div>
                )}
            </div>
        </div>
    );
}
