'use client';

import { Ban, Eye, Pencil, Globe, Smartphone, RotateCcw } from 'lucide-react';
import {
    WEB_MODULES,
    MOBILE_MODULES,
    buildRoleDefaultLevels,
    normalizePermissionLevel,
    type AppModuleDefinition,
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
            ...(canAccessMobile ? MOBILE_MODULES : []),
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

            {/* Mobile / Field & Workshop Screens */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: '#10b981' }}>
                        <Smartphone size={14} />
                        <span>Mobil / Saha & Atölye Ekranları ({MOBILE_MODULES.length})</span>
                    </div>
                </div>

                {canAccessMobile ? (
                    <div className="perm-grid">
                        {MOBILE_MODULES.map(renderModuleCard)}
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
                        🔒 <strong>Mobil Erişimi Kapalı:</strong> Bu kullanıcı telefon tarayıcısından veya Saha/Atölye ekranlarından giriş yapamaz. Açmak için yukarıdan &quot;Mobil Erişimi&quot;ni açın.
                    </div>
                )}
            </div>
        </div>
    );
}
