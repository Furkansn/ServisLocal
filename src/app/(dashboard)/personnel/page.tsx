'use client';

import { useState, useEffect, useMemo, useTransition } from 'react';
import { useSession } from 'next-auth/react';
import {
    Globe,
    Smartphone,
    ShieldCheck,
    Search,
    X,
    Plus,
    Pencil,
    Trash2,
    Lock,
    Crown,
    LayoutGrid,
} from 'lucide-react';
import {
    getPersonnel,
    createPersonnel,
    updatePersonnel,
    deletePersonnel,
} from '@/actions/personnel';
import {
    APP_MODULES,
    ROLE_LABELS,
    ROLE_SHORT_LABELS,
    buildRoleDefaultLevels,
    canViewModule,
    isSuperAdminRole,
    normalizePermissionsMap,
    type PermissionLevel,
    type PermissionsMap,
} from '@/lib/permissions';
import { ModulePermissionsEditor } from '@/components/personnel/ModulePermissionsEditor';
import { useModulePermission } from '@/hooks/useModulePermission';

type Personnel = Awaited<ReturnType<typeof getPersonnel>>[0];

const ROLE_ORDER = ['SUPER_ADMIN', 'COMPANY_ADMIN', 'OPERATOR', 'SERVICE_STAFF', 'TECHNICIAN'] as const;

export default function PersonnelPage() {
    const { data: session } = useSession();
    const currentUserId = session?.user?.id;
    const { canEdit, isReadOnly, isSuperAdmin, isCompanyAdmin } = useModulePermission('personnel');

    const [personnel, setPersonnel] = useState<Personnel[]>([]);
    const [isPending, startTransition] = useTransition();
    const [showForm, setShowForm] = useState(false);
    const [editingPersonnel, setEditingPersonnel] = useState<Personnel | null>(null);
    const [formError, setFormError] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);

    // Search & filter state (LocalCheck style)
    const [searchQuery, setSearchQuery] = useState('');
    const [roleFilter, setRoleFilter] = useState('ALL');
    const [statusFilter, setStatusFilter] = useState('ALL');

    // Controlled modal form state
    const [formName, setFormName] = useState('');
    const [formEmail, setFormEmail] = useState('');
    const [formPassword, setFormPassword] = useState('');
    const [formPhone, setFormPhone] = useState('');
    const [formIsActive, setFormIsActive] = useState(true);
    const [formRoles, setFormRoles] = useState<string[]>(['OPERATOR']);
    const [formCanAccessWeb, setFormCanAccessWeb] = useState(true);
    const [formCanAccessMobile, setFormCanAccessMobile] = useState(true);
    const [formPermissions, setFormPermissions] = useState<Record<string, PermissionLevel>>({});

    const load = () => {
        startTransition(async () => {
            try {
                const list = await getPersonnel();
                setPersonnel(list);
            } catch (err) {
                console.error('Personel listesi alınamadı:', err);
            }
        });
    };

    useEffect(() => {
        load();
    }, []);

    const filteredPersonnel = useMemo(() => {
        return personnel.filter((p) => {
            const pRoles = p.roles.map((r: any) => r.role as string);
            if (roleFilter !== 'ALL' && !pRoles.includes(roleFilter)) return false;
            if (statusFilter === 'ACTIVE' && !p.isActive) return false;
            if (statusFilter === 'PASSIVE' && p.isActive) return false;

            if (!searchQuery.trim()) return true;
            const q = searchQuery.toLowerCase().trim();
            return (
                p.name.toLowerCase().includes(q) ||
                p.email.toLowerCase().includes(q) ||
                (p.phone && p.phone.toLowerCase().includes(q)) ||
                pRoles.some((r) => (ROLE_LABELS[r] || r).toLowerCase().includes(q))
            );
        });
    }, [personnel, searchQuery, roleFilter, statusFilter]);

    const activeCount = useMemo(() => personnel.filter((p) => p.isActive).length, [personnel]);

    const canModifyTarget = (p: Personnel) => {
        if (!canEdit) return false;
        const targetRoles = p.roles.map((r: any) => r.role as string);
        if (targetRoles.includes('SUPER_ADMIN')) return isSuperAdmin;
        if (targetRoles.includes('COMPANY_ADMIN')) return isSuperAdmin || p.id === currentUserId;
        return true;
    };

    const canDeleteTarget = (p: Personnel) => {
        if (!canEdit || p.id === currentUserId) return false;
        const targetRoles = p.roles.map((r: any) => r.role as string);
        if (targetRoles.includes('SUPER_ADMIN')) return isSuperAdmin;
        if (targetRoles.includes('COMPANY_ADMIN')) return isSuperAdmin;
        return true;
    };

    const openCreateForm = () => {
        const defaultRoles = ['OPERATOR'];
        setEditingPersonnel(null);
        setFormName('');
        setFormEmail('');
        setFormPassword('');
        setFormPhone('');
        setFormIsActive(true);
        setFormRoles(defaultRoles);
        setFormCanAccessWeb(true);
        setFormCanAccessMobile(false);
        setFormPermissions(buildRoleDefaultLevels(defaultRoles));
        setFormError('');
        setShowForm(true);
    };

    const openEditForm = (p: Personnel) => {
        if (!canModifyTarget(p)) {
            alert('Bu hesap üzerinde değişiklik yapma yetkiniz bulunmamaktadır.');
            return;
        }
        const pRoles = p.roles.map((r: any) => r.role as string);
        const defaults = buildRoleDefaultLevels(pRoles);
        const existingPerms = normalizePermissionsMap(p.permissions as Record<string, unknown> | null);

        setEditingPersonnel(p);
        setFormName(p.name);
        setFormEmail(p.email);
        setFormPassword('');
        setFormPhone(p.phone || '');
        setFormIsActive(p.isActive);
        setFormRoles(pRoles);
        setFormCanAccessWeb(p.canAccessWeb !== false);
        setFormCanAccessMobile(p.canAccessMobile !== false);
        setFormPermissions({ ...defaults, ...existingPerms });
        setFormError('');
        setShowForm(true);
    };

    const handleToggleRole = (roleKey: string) => {
        const isSelected = formRoles.includes(roleKey);
        const nextRoles = isSelected
            ? formRoles.filter((r) => r !== roleKey)
            : [...formRoles, roleKey];

        setFormRoles(nextRoles);

        // On new user creation, auto-sync smart platform & module defaults when roles change
        if (!editingPersonnel) {
            const hasWebRole = nextRoles.some((r) => ['SUPER_ADMIN', 'COMPANY_ADMIN', 'OPERATOR'].includes(r));
            const hasMobileRole = nextRoles.some((r) => ['SUPER_ADMIN', 'COMPANY_ADMIN', 'SERVICE_STAFF', 'TECHNICIAN'].includes(r));
            setFormCanAccessWeb(hasWebRole);
            setFormCanAccessMobile(hasMobileRole);
            setFormPermissions(buildRoleDefaultLevels(nextRoles));
        }
    };

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setFormError('');

        if (formRoles.length === 0) {
            setFormError('En az bir rol seçmelisiniz.');
            return;
        }
        if (!editingPersonnel && formPassword.length < 6) {
            setFormError('Şifre en az 6 karakter olmalıdır.');
            return;
        }

        const targetSuperAdmin = isSuperAdminRole(formRoles);

        setIsSaving(true);
        try {
            if (editingPersonnel) {
                await updatePersonnel(editingPersonnel.id, {
                    name: formName,
                    email: formEmail,
                    password: formPassword || undefined,
                    phone: formPhone || undefined,
                    roles: formRoles,
                    isActive: formIsActive,
                    canAccessWeb: targetSuperAdmin ? true : formCanAccessWeb,
                    canAccessMobile: targetSuperAdmin ? true : formCanAccessMobile,
                    permissions: targetSuperAdmin ? null : formPermissions,
                });
            } else {
                await createPersonnel({
                    name: formName,
                    email: formEmail,
                    password: formPassword,
                    phone: formPhone || undefined,
                    roles: formRoles,
                    canAccessWeb: targetSuperAdmin ? true : formCanAccessWeb,
                    canAccessMobile: targetSuperAdmin ? true : formCanAccessMobile,
                    permissions: targetSuperAdmin ? null : formPermissions,
                });
            }
            setShowForm(false);
            setEditingPersonnel(null);
            load();
        } catch (err: any) {
            setFormError(err?.message || 'Kaydedilirken bir hata oluştu.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async (p: Personnel) => {
        if (!canDeleteTarget(p)) {
            alert('Bu hesabı silme yetkiniz bulunmamaktadır.');
            return;
        }

        if (!confirm(`"${p.name}" adlı personeli silmek / pasife almak istediğinize emin misiniz?`)) return;
        setIsDeleting(true);
        try {
            const res = await deletePersonnel(p.id);
            alert(res.message);
            if (showForm) setShowForm(false);
            setEditingPersonnel(null);
            load();
        } catch (err: any) {
            alert('Hata: ' + (err?.message || err));
        } finally {
            setIsDeleting(false);
        }
    };

    const getVisibleModuleCount = (p: Personnel) => {
        const pRoles = p.roles.map((r: any) => r.role as string);
        const opts = {
            roles: pRoles,
            permissions: (p.permissions as PermissionsMap | null) || null,
            canAccessWeb: p.canAccessWeb,
            canAccessMobile: p.canAccessMobile,
        };
        return APP_MODULES.filter((m) => canViewModule(m.key, opts)).length;
    };

    const renderAccessBadges = (p: Personnel) => {
        const pRoles = p.roles.map((r: any) => r.role as string);
        const isSuper = isSuperAdminRole(pRoles);
        const webOn = isSuper || p.canAccessWeb !== false;
        const mobOn = isSuper || p.canAccessMobile !== false;
        const allowedCount = getVisibleModuleCount(p);

        return (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', alignItems: 'center' }}>
                <span
                    title={webOn ? 'Web & Yönetim Paneli Erişimi Açık' : 'Web Erişimi Kapalı'}
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '11px',
                        fontWeight: 600,
                        padding: '2px 7px',
                        borderRadius: '6px',
                        border: webOn ? '1px solid rgba(59, 130, 246, 0.35)' : '1px solid var(--border-primary)',
                        background: webOn ? 'rgba(59, 130, 246, 0.12)' : 'var(--bg-tertiary)',
                        color: webOn ? '#3b82f6' : 'var(--text-tertiary)',
                        textDecoration: webOn ? 'none' : 'line-through',
                        opacity: webOn ? 1 : 0.65,
                    }}
                >
                    <Globe size={11} />
                    Web
                </span>

                <span
                    title={mobOn ? 'Mobil & Saha/Atölye Erişimi Açık' : 'Mobil Erişimi Kapalı'}
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '11px',
                        fontWeight: 600,
                        padding: '2px 7px',
                        borderRadius: '6px',
                        border: mobOn ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid var(--border-primary)',
                        background: mobOn ? 'rgba(16, 185, 129, 0.12)' : 'var(--bg-tertiary)',
                        color: mobOn ? '#10b981' : 'var(--text-tertiary)',
                        textDecoration: mobOn ? 'none' : 'line-through',
                        opacity: mobOn ? 1 : 0.65,
                    }}
                >
                    <Smartphone size={11} />
                    Mobil
                </span>

                <span
                    title={`Erişebildiği toplam sayfa sayısı (${allowedCount}/${APP_MODULES.length})`}
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '11px',
                        fontWeight: 600,
                        padding: '2px 7px',
                        borderRadius: '6px',
                        border: '1px solid rgba(99, 102, 241, 0.3)',
                        background: 'rgba(99, 102, 241, 0.1)',
                        color: '#818cf8',
                    }}
                >
                    <LayoutGrid size={11} />
                    {allowedCount}/{APP_MODULES.length}
                </span>
            </div>
        );
    };

    const renderAdminBadge = (rolesList: string[]) => {
        if (rolesList.includes('SUPER_ADMIN')) {
            return (
                <span
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '10.5px',
                        background: 'rgba(234, 179, 8, 0.16)',
                        color: '#eab308',
                        border: '1px solid rgba(234, 179, 8, 0.38)',
                        padding: '1px 7px',
                        borderRadius: '5px',
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                    }}
                >
                    <Crown size={11} />
                    Süper Admin
                </span>
            );
        }
        if (rolesList.includes('COMPANY_ADMIN')) {
            return (
                <span
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '10.5px',
                        background: 'rgba(99, 102, 241, 0.16)',
                        color: '#818cf8',
                        border: '1px solid rgba(99, 102, 241, 0.38)',
                        padding: '1px 7px',
                        borderRadius: '5px',
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                    }}
                >
                    <ShieldCheck size={11} />
                    Firma Admini
                </span>
            );
        }
        return null;
    };

    const targetFormIsSuperAdmin = isSuperAdminRole(formRoles);

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Header */}
            <div className="page-header" style={{ marginBottom: 0 }}>
                <div>
                    <h1 className="page-title">Personel & Yetki Yönetimi</h1>
                    <p className="page-subtitle">
                        {personnel.length} personel ({activeCount} aktif) · Kullanıcı rolleri, web/mobil erişim ve sayfa yetkileri
                    </p>
                </div>
                {canEdit && (
                    <button
                        className="btn btn-primary"
                        onClick={openCreateForm}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                        <Plus size={16} />
                        Yeni Personel
                    </button>
                )}
            </div>

            {/* Search & Filters Bar (LocalCheck Style) */}
            <div
                style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '10px',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                }}
            >
                <div style={{ position: 'relative', flex: '1 1 260px', minWidth: '220px' }}>
                    <Search
                        size={15}
                        style={{
                            position: 'absolute',
                            left: '12px',
                            top: '50%',
                            transform: 'translateY(-50%)',
                            color: 'var(--text-tertiary)',
                            pointerEvents: 'none',
                        }}
                    />
                    <input
                        type="text"
                        className="form-input"
                        placeholder="İsim, e-posta, telefon veya rol ara..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        style={{ paddingLeft: '36px', paddingRight: '32px' }}
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            style={{
                                position: 'absolute',
                                right: '10px',
                                top: '50%',
                                transform: 'translateY(-50%)',
                                background: 'none',
                                border: 'none',
                                color: 'var(--text-tertiary)',
                                cursor: 'pointer',
                                display: 'inline-flex',
                            }}
                        >
                            <X size={15} />
                        </button>
                    )}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                    <select
                        className="form-select"
                        value={roleFilter}
                        onChange={(e) => setRoleFilter(e.target.value)}
                        style={{ width: 'auto', minWidth: '155px' }}
                    >
                        <option value="ALL">Tüm Roller</option>
                        {ROLE_ORDER.map((r) => (
                            <option key={r} value={r}>
                                {ROLE_SHORT_LABELS[r]}
                            </option>
                        ))}
                    </select>

                    <select
                        className="form-select"
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        style={{ width: 'auto', minWidth: '130px' }}
                    >
                        <option value="ALL">Tüm Durumlar</option>
                        <option value="ACTIVE">Sadece Aktif</option>
                        <option value="PASSIVE">Sadece Pasif</option>
                    </select>

                    <span
                        className="badge"
                        style={{
                            background: 'var(--bg-tertiary)',
                            color: 'var(--text-secondary)',
                            border: '1px solid var(--border-primary)',
                            padding: '8px 12px',
                            fontFamily: 'monospace',
                            fontSize: '12px',
                        }}
                    >
                        {filteredPersonnel.length} / {personnel.length}
                    </span>
                </div>
            </div>

            {/* Desktop Table */}
            <div className="table-container personnel-desktop-table">
                <table className="table">
                    <thead>
                        <tr>
                            <th>Kullanıcı</th>
                            <th>Telefon</th>
                            <th>Roller</th>
                            <th>Platform & Sayfa Erişimi</th>
                            <th>Durum</th>
                            {canEdit && <th style={{ textAlign: 'right' }}>İşlemler</th>}
                        </tr>
                    </thead>
                    <tbody>
                        {isPending && personnel.length === 0 ? (
                            <tr>
                                <td colSpan={canEdit ? 6 : 5} style={{ textAlign: 'center', padding: '32px', color: 'var(--text-tertiary)' }}>
                                    Personel listesi yükleniyor...
                                </td>
                            </tr>
                        ) : filteredPersonnel.length === 0 ? (
                            <tr>
                                <td colSpan={canEdit ? 6 : 5} style={{ textAlign: 'center', padding: '32px', color: 'var(--text-tertiary)' }}>
                                    Arama kriterlerine uygun personel bulunamadı.
                                </td>
                            </tr>
                        ) : (
                            filteredPersonnel.map((p) => {
                                const pRoles = p.roles.map((r: any) => r.role as string);
                                const modifiable = canModifyTarget(p);
                                const deletable = canDeleteTarget(p);

                                return (
                                    <tr key={p.id}>
                                        <td>
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                                    <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{p.name}</span>
                                                    {renderAdminBadge(pRoles)}
                                                </div>
                                                <span style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>{p.email}</span>
                                            </div>
                                        </td>
                                        <td style={{ whiteSpace: 'nowrap', fontSize: '13px' }}>{p.phone || '-'}</td>
                                        <td>
                                            <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                                                {p.roles.map((r: any) => (
                                                    <span key={r.id} className="badge badge-info" style={{ fontSize: '11px' }}>
                                                        {ROLE_SHORT_LABELS[r.role] || r.role}
                                                    </span>
                                                ))}
                                            </div>
                                        </td>
                                        <td>{renderAccessBadges(p)}</td>
                                        <td>
                                            <span className={`badge ${p.isActive ? 'badge-success' : 'badge-danger'}`}>
                                                {p.isActive ? 'Aktif' : 'Pasif'}
                                            </span>
                                        </td>
                                        {canEdit && (
                                            <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                <div style={{ display: 'inline-flex', gap: '6px', justifyContent: 'flex-end', alignItems: 'center' }}>
                                                    {modifiable ? (
                                                        <>
                                                            <button
                                                                className="btn btn-secondary btn-sm"
                                                                onClick={() => openEditForm(p)}
                                                                style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                                                            >
                                                                <Pencil size={13} />
                                                                Yetkiler & Düzenle
                                                            </button>
                                                            {deletable && (
                                                                <button
                                                                    className="btn btn-ghost btn-sm"
                                                                    onClick={() => handleDelete(p)}
                                                                    style={{ color: 'var(--color-danger)', border: '1px solid rgba(239, 68, 68, 0.25)' }}
                                                                    title="Personeli Sil / Pasife Al"
                                                                    disabled={isDeleting}
                                                                >
                                                                    <Trash2 size={14} />
                                                                </button>
                                                            )}
                                                        </>
                                                    ) : (
                                                        <span
                                                            title="Bu hesap üzerinde sadece Süper Admin değişiklik yapabilir."
                                                            style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '4px',
                                                                fontSize: '11.5px',
                                                                color: 'var(--text-tertiary)',
                                                                background: 'var(--bg-tertiary)',
                                                                padding: '4px 10px',
                                                                borderRadius: '6px',
                                                                border: '1px solid var(--border-primary)',
                                                            }}
                                                        >
                                                            <Lock size={12} /> Korumalı
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                        )}
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>

            {/* Mobile Card List (Responsive Mobile View) */}
            <div className="personnel-mobile-cards">
                {filteredPersonnel.length === 0 ? (
                    <div className="card" style={{ padding: '24px', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                        Arama kriterlerine uygun personel bulunamadı.
                    </div>
                ) : (
                    filteredPersonnel.map((p) => {
                        const pRoles = p.roles.map((r: any) => r.role as string);
                        const modifiable = canModifyTarget(p);
                        const deletable = canDeleteTarget(p);

                        return (
                            <div
                                key={p.id}
                                className="card"
                                style={{
                                    padding: '14px',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '10px',
                                }}
                            >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                                    <div style={{ minWidth: 0 }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                            <span style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-primary)' }}>
                                                {p.name}
                                            </span>
                                            {renderAdminBadge(pRoles)}
                                        </div>
                                        <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', marginTop: '2px' }}>
                                            {p.email} {p.phone ? `· ${p.phone}` : ''}
                                        </div>
                                    </div>
                                    <span className={`badge ${p.isActive ? 'badge-success' : 'badge-danger'}`}>
                                        {p.isActive ? 'Aktif' : 'Pasif'}
                                    </span>
                                </div>

                                <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                                    {p.roles.map((r: any) => (
                                        <span key={r.id} className="badge badge-info" style={{ fontSize: '11px' }}>
                                            {ROLE_SHORT_LABELS[r.role] || r.role}
                                        </span>
                                    ))}
                                </div>

                                <div>{renderAccessBadges(p)}</div>

                                {canEdit && (
                                    <div style={{ display: 'flex', gap: '8px', paddingTop: '6px', borderTop: '1px solid var(--border-primary)' }}>
                                        {modifiable ? (
                                            <>
                                                <button
                                                    className="btn btn-secondary btn-sm"
                                                    onClick={() => openEditForm(p)}
                                                    style={{ flex: 1, justifyContent: 'center' }}
                                                >
                                                    <Pencil size={14} /> Yetkiler & Düzenle
                                                </button>
                                                {deletable && (
                                                    <button
                                                        className="btn btn-ghost btn-sm"
                                                        onClick={() => handleDelete(p)}
                                                        style={{ color: 'var(--color-danger)', border: '1px solid rgba(239, 68, 68, 0.25)' }}
                                                        disabled={isDeleting}
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>
                                                )}
                                            </>
                                        ) : (
                                            <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                                <Lock size={13} /> Korumalı Hesap (Sadece Süper Admin düzenleyebilir)
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })
                )}
            </div>

            {/* Create / Edit Modal (LocalCheck Wide Permissions Layout) */}
            {showForm && (
                <div className="modal-overlay" onClick={() => !isSaving && !isDeleting && setShowForm(false)}>
                    <div
                        className="modal"
                        onClick={(e) => e.stopPropagation()}
                        style={{ maxWidth: '880px', width: '96%', maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}
                    >
                        <div className="modal-header">
                            <div>
                                <h3 className="modal-title">
                                    {editingPersonnel ? `✏️ ${editingPersonnel.name} — Düzenle & Yetkilendir` : '➕ Yeni Personel Oluştur'}
                                </h3>
                                <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--text-tertiary)' }}>
                                    Kullanıcı bilgileri, rolleri, Web/Mobil platform erişimi ve sayfa bazlı yetkileri belirleyin
                                </p>
                            </div>
                            <button
                                className="btn btn-ghost btn-icon btn-sm"
                                onClick={() => !isSaving && !isDeleting && setShowForm(false)}
                            >
                                ✕
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', flex: 1 }}>
                            <div className="modal-body" style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                {/* 1. Basic Info */}
                                <div className="form-row" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
                                    <div className="form-group" style={{ marginBottom: 0 }}>
                                        <label className="form-label required">Ad Soyad</label>
                                        <input
                                            className="form-input"
                                            required
                                            value={formName}
                                            onChange={(e) => setFormName(e.target.value)}
                                        />
                                    </div>
                                    <div className="form-group" style={{ marginBottom: 0 }}>
                                        <label className="form-label required">E-posta</label>
                                        <input
                                            type="email"
                                            className="form-input"
                                            required
                                            value={formEmail}
                                            onChange={(e) => setFormEmail(e.target.value)}
                                        />
                                    </div>
                                    <div className="form-group" style={{ marginBottom: 0 }}>
                                        <label className="form-label">Telefon</label>
                                        <input
                                            className="form-input"
                                            value={formPhone}
                                            onChange={(e) => setFormPhone(e.target.value)}
                                            placeholder="05XX XXX XX XX"
                                        />
                                    </div>
                                    <div className="form-group" style={{ marginBottom: 0 }}>
                                        <label className={editingPersonnel ? 'form-label' : 'form-label required'}>
                                            Şifre
                                        </label>
                                        <input
                                            type="password"
                                            className="form-input"
                                            required={!editingPersonnel}
                                            minLength={6}
                                            value={formPassword}
                                            onChange={(e) => setFormPassword(e.target.value)}
                                            placeholder={editingPersonnel ? '(Değiştirmek için doldurun)' : 'En az 6 karakter'}
                                        />
                                    </div>
                                </div>

                                {editingPersonnel && (
                                    <label
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '8px',
                                            cursor: 'pointer',
                                            fontSize: '13px',
                                            fontWeight: 600,
                                        }}
                                    >
                                        <input
                                            type="checkbox"
                                            className="form-checkbox"
                                            checked={formIsActive}
                                            onChange={(e) => setFormIsActive(e.target.checked)}
                                            disabled={editingPersonnel.id === currentUserId}
                                        />
                                        <span>Aktif Personel (İşaret kaldırılırsa sisteme giriş yapamaz)</span>
                                    </label>
                                )}

                                {/* 2. Roles */}
                                <div
                                    style={{
                                        padding: '14px',
                                        borderRadius: '12px',
                                        background: 'var(--bg-tertiary)',
                                        border: '1px solid var(--border-primary)',
                                    }}
                                >
                                    <div style={{ fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-secondary)', marginBottom: '10px' }}>
                                        Roller (En az bir rol seçin)
                                    </div>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                        {ROLE_ORDER.map((roleKey) => {
                                            const isSuperRole = roleKey === 'SUPER_ADMIN';
                                            const isCompanyRole = roleKey === 'COMPANY_ADMIN';
                                            const isSelfSuper = editingPersonnel?.id === currentUserId && isSuperRole;
                                            const isRoleDisabled =
                                                ((isSuperRole || isCompanyRole) && !isSuperAdmin) || isSelfSuper;
                                            const checked = formRoles.includes(roleKey);

                                            return (
                                                <label
                                                    key={roleKey}
                                                    style={{
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: '8px',
                                                        padding: '8px 12px',
                                                        borderRadius: '8px',
                                                        border: checked
                                                            ? isSuperRole
                                                                ? '1px solid rgba(234, 179, 8, 0.55)'
                                                                : '1px solid var(--brand-primary)'
                                                            : '1px solid var(--border-primary)',
                                                        background: checked
                                                            ? isSuperRole
                                                                ? 'rgba(234, 179, 8, 0.12)'
                                                                : 'rgba(99, 102, 241, 0.12)'
                                                            : 'var(--bg-secondary)',
                                                        cursor: isRoleDisabled ? 'not-allowed' : 'pointer',
                                                        opacity: isRoleDisabled ? 0.55 : 1,
                                                        fontSize: '12.5px',
                                                        fontWeight: 600,
                                                    }}
                                                    title={
                                                        (isSuperRole || isCompanyRole) && !isSuperAdmin
                                                            ? 'Sadece Süper Admin tarafından atanabilir'
                                                            : undefined
                                                    }
                                                >
                                                    <input
                                                        type="checkbox"
                                                        className="form-checkbox"
                                                        checked={checked}
                                                        disabled={isRoleDisabled}
                                                        onChange={() => handleToggleRole(roleKey)}
                                                    />
                                                    <span>{ROLE_LABELS[roleKey]}</span>
                                                </label>
                                            );
                                        })}
                                    </div>
                                    {!isSuperAdmin && isCompanyAdmin && (
                                        <p style={{ margin: '8px 0 0', fontSize: '11.5px', color: 'var(--text-tertiary)' }}>
                                            ℹ️ Firma Admini olarak Operatör, Servis Personeli ve Teknisyen hesaplarının tüm Web/Mobil ve sayfa yetkilerini düzenleyebilirsiniz.
                                        </p>
                                    )}
                                </div>

                                {/* 3. Platform & Page Permissions (LocalCheck Style) */}
                                <div
                                    style={{
                                        padding: '16px',
                                        borderRadius: '12px',
                                        background: 'var(--bg-tertiary)',
                                        border: '1px solid var(--border-primary)',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: '14px',
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-secondary)' }}>
                                        <ShieldCheck size={16} style={{ color: '#10b981' }} />
                                        <span>Platform & Sayfa Yetkilendirme</span>
                                    </div>

                                    {targetFormIsSuperAdmin ? (
                                        <div
                                            style={{
                                                padding: '12px 14px',
                                                borderRadius: '10px',
                                                background: 'rgba(234, 179, 8, 0.1)',
                                                border: '1px solid rgba(234, 179, 8, 0.35)',
                                                color: 'var(--text-primary)',
                                                fontSize: '13px',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '10px',
                                            }}
                                        >
                                            <Crown size={18} style={{ color: '#eab308', flexShrink: 0 }} />
                                            <span>
                                                <strong>Süper Admin Tam Yetkisi:</strong> Bu rol her zaman Web ve Mobil erişime ve tüm sayfalarda tam düzenleme yetkisine sahiptir.
                                            </span>
                                        </div>
                                    ) : (
                                        <>
                                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
                                                {/* Web Access Select */}
                                                <div
                                                    style={{
                                                        padding: '12px',
                                                        borderRadius: '10px',
                                                        background: 'var(--bg-secondary)',
                                                        border: formCanAccessWeb
                                                            ? '1px solid rgba(59, 130, 246, 0.4)'
                                                            : '1px solid var(--border-primary)',
                                                    }}
                                                >
                                                    <label
                                                        style={{
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            gap: '6px',
                                                            fontSize: '12.5px',
                                                            fontWeight: 700,
                                                            marginBottom: '6px',
                                                            color: 'var(--text-primary)',
                                                        }}
                                                    >
                                                        <Globe size={15} style={{ color: '#3b82f6' }} />
                                                        Web Erişimi (Masaüstü & Panel)
                                                    </label>
                                                    <select
                                                        className="form-select"
                                                        value={formCanAccessWeb ? 'true' : 'false'}
                                                        onChange={(e) => setFormCanAccessWeb(e.target.value === 'true')}
                                                    >
                                                        <option value="true">✅ Açık (İzinli)</option>
                                                        <option value="false">🚫 Kapalı (Yasak)</option>
                                                    </select>
                                                    <p style={{ margin: '6px 0 0', fontSize: '11px', color: 'var(--text-tertiary)' }}>
                                                        Kapalıysa bilgisayardan giriş ve yönetim paneli sayfaları engellenir.
                                                    </p>
                                                </div>

                                                {/* Mobile Access Select */}
                                                <div
                                                    style={{
                                                        padding: '12px',
                                                        borderRadius: '10px',
                                                        background: 'var(--bg-secondary)',
                                                        border: formCanAccessMobile
                                                            ? '1px solid rgba(16, 185, 129, 0.4)'
                                                            : '1px solid var(--border-primary)',
                                                    }}
                                                >
                                                    <label
                                                        style={{
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            gap: '6px',
                                                            fontSize: '12.5px',
                                                            fontWeight: 700,
                                                            marginBottom: '6px',
                                                            color: 'var(--text-primary)',
                                                        }}
                                                    >
                                                        <Smartphone size={15} style={{ color: '#10b981' }} />
                                                        Mobil Erişimi (Telefon & Saha/Atölye)
                                                    </label>
                                                    <select
                                                        className="form-select"
                                                        value={formCanAccessMobile ? 'true' : 'false'}
                                                        onChange={(e) => setFormCanAccessMobile(e.target.value === 'true')}
                                                    >
                                                        <option value="true">✅ Açık (İzinli)</option>
                                                        <option value="false">🚫 Kapalı (Yasak)</option>
                                                    </select>
                                                    <p style={{ margin: '6px 0 0', fontSize: '11px', color: 'var(--text-tertiary)' }}>
                                                        Kapalıysa telefondan giriş ve Saha/Atölye mobil ekranları engellenir.
                                                    </p>
                                                </div>
                                            </div>

                                            <ModulePermissionsEditor
                                                roles={formRoles}
                                                canAccessWeb={formCanAccessWeb}
                                                canAccessMobile={formCanAccessMobile}
                                                value={formPermissions}
                                                onChange={setFormPermissions}
                                            />
                                        </>
                                    )}
                                </div>

                                {formError && (
                                    <div
                                        style={{
                                            padding: '10px 12px',
                                            background: 'var(--color-danger-bg)',
                                            color: 'var(--color-danger)',
                                            borderRadius: '8px',
                                            fontSize: '13px',
                                        }}
                                    >
                                        {formError}
                                    </div>
                                )}
                            </div>

                            <div
                                className="modal-footer"
                                style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    borderTop: '1px solid var(--border-primary)',
                                    paddingTop: '12px',
                                }}
                            >
                                <div>
                                    {editingPersonnel && canDeleteTarget(editingPersonnel) && (
                                        <button
                                            type="button"
                                            className="btn btn-ghost btn-sm"
                                            onClick={() => handleDelete(editingPersonnel)}
                                            style={{ color: 'var(--color-danger)' }}
                                            disabled={isDeleting || isSaving}
                                        >
                                            <Trash2 size={14} /> Personeli Sil
                                        </button>
                                    )}
                                </div>
                                <div style={{ display: 'flex', gap: '8px' }}>
                                    <button
                                        type="button"
                                        className="btn btn-secondary"
                                        onClick={() => setShowForm(false)}
                                        disabled={isSaving || isDeleting}
                                    >
                                        İptal
                                    </button>
                                    <button type="submit" className="btn btn-primary" disabled={isSaving || isDeleting}>
                                        {isSaving ? 'Kaydediliyor...' : editingPersonnel ? 'Değişiklikleri Kaydet' : 'Personel Oluştur'}
                                    </button>
                                </div>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
