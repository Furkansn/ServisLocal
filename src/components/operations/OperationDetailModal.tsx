'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
    X,
    Wrench,
    Camera,
    ExternalLink,
    Edit3,
    User,
    Tv,
    Package,
    Clock,
    ShieldCheck,
    FileText,
    ChevronLeft,
    ChevronRight,
    ZoomIn,
    AlertTriangle,
    ShoppingBag,
} from 'lucide-react';
import { getOperationTicketDetail } from '@/actions/operations';
import {
    OPERATION_TYPE_LABELS,
    REQUEST_TYPE_LABELS,
    PRIORITY_LABELS,
    formatCurrency,
    formatDateTime,
} from '@/lib/constants';
import { STATUS_LABELS, STATUS_COLORS } from '@/lib/state-machine';

type TicketDetail = NonNullable<Awaited<ReturnType<typeof getOperationTicketDetail>>>;

const PHOTO_TYPE_LABELS: Record<string, { label: string; color: string; bg: string }> = {
    BROKEN_DEVICE: { label: 'Arızalı Cihaz', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.14)' },
    BARCODE: { label: 'Barkod / Etiket', color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.14)' },
    WORKING_DEVICE: { label: 'Çalışır Hali', color: '#10b981', bg: 'rgba(16, 185, 129, 0.14)' },
    OTHER: { label: 'Diğer', color: '#8b5cf6', bg: 'rgba(139, 92, 246, 0.14)' },
};

const OP_ACCENTS: Record<string, { color: string; bg: string; border: string }> = {
    SCREEN_CHANGE: { color: '#38bdf8', bg: 'rgba(14, 165, 233, 0.13)', border: 'rgba(14, 165, 233, 0.3)' },
    LED_CHANGE: { color: '#fbbf24', bg: 'rgba(245, 158, 11, 0.13)', border: 'rgba(245, 158, 11, 0.3)' },
    LGP_CHANGE: { color: '#c084fc', bg: 'rgba(168, 85, 247, 0.13)', border: 'rgba(168, 85, 247, 0.3)' },
    BOARD_REPAIR: { color: '#34d399', bg: 'rgba(16, 185, 129, 0.13)', border: 'rgba(16, 185, 129, 0.3)' },
    OTHER: { color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.13)', border: 'rgba(148, 163, 184, 0.3)' },
};

interface OperationDetailModalProps {
    ticketId: string | null;
    highlightedOperationId?: string | null;
    onClose: () => void;
    onEditOperation?: () => void;
}

export default function OperationDetailModal({
    ticketId,
    highlightedOperationId,
    onClose,
    onEditOperation,
}: OperationDetailModalProps) {
    const [detail, setDetail] = useState<TicketDetail | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

    useEffect(() => {
        if (!ticketId) {
            setDetail(null);
            setLightboxIdx(null);
            return;
        }
        let cancelled = false;
        setLoading(true);
        setError('');
        getOperationTicketDetail(ticketId)
            .then((res) => {
                if (!cancelled) setDetail(res);
            })
            .catch((err) => {
                if (!cancelled) setError(err?.message || 'Tamir detayları yüklenemedi.');
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [ticketId]);

    // Keyboard navigation for Escape & Lightbox arrows
    useEffect(() => {
        if (!ticketId) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                if (lightboxIdx !== null) {
                    setLightboxIdx(null);
                } else {
                    onClose();
                }
            } else if (lightboxIdx !== null && detail?.photos?.length) {
                if (e.key === 'ArrowRight') {
                    setLightboxIdx((prev) => (prev === null ? 0 : (prev + 1) % detail.photos.length));
                } else if (e.key === 'ArrowLeft') {
                    setLightboxIdx((prev) =>
                        prev === null ? 0 : (prev - 1 + detail.photos.length) % detail.photos.length
                    );
                }
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [ticketId, lightboxIdx, detail?.photos?.length, onClose]);

    if (!ticketId) return null;

    const contact = detail?.customer || detail?.repairer;
    const isRepairer = detail?.customerType === 'REPAIRER';
    const statusColor = detail?.status
        ? STATUS_COLORS[detail.status as keyof typeof STATUS_COLORS] || '#64748b'
        : '#64748b';
    const statusLabel = detail?.status
        ? STATUS_LABELS[detail.status as keyof typeof STATUS_LABELS] || detail.status
        : '';
    const allNotes = detail
        ? [
              ...(detail.customerNotes || []).map((n) => ({
                  id: n.id,
                  author: n.personnel?.name || 'Personel',
                  content: n.content,
                  createdAt: n.createdAt,
              })),
              ...(detail.repairerNotes || []).map((n) => ({
                  id: n.id,
                  author: n.personnel?.name || 'Personel',
                  content: n.content,
                  createdAt: n.createdAt,
              })),
          ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        : [];

    const formatAmount = (val: number) => {
        if ((detail as any)?.currency === 'USD') return `$ ${val.toLocaleString('tr-TR')}`;
        return formatCurrency(val);
    };

    return (
        <>
            <div
                onClick={onClose}
                style={{
                    position: 'fixed',
                    inset: 0,
                    background: 'rgba(6, 10, 20, 0.72)',
                    backdropFilter: 'blur(6px)',
                    WebkitBackdropFilter: 'blur(6px)',
                    zIndex: 1050,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '16px',
                }}
            >
                <div
                    onClick={(e) => e.stopPropagation()}
                    style={{
                        width: '100%',
                        maxWidth: '920px',
                        maxHeight: '90vh',
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-primary)',
                        borderRadius: '18px',
                        boxShadow: '0 24px 70px rgba(0, 0, 0, 0.45)',
                        display: 'flex',
                        flexDirection: 'column',
                        overflow: 'hidden',
                    }}
                >
                    {/* Header */}
                    <div
                        style={{
                            padding: '16px 22px',
                            borderBottom: '1px solid var(--border-primary)',
                            background: 'var(--bg-secondary)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            gap: '14px',
                            flexWrap: 'wrap',
                        }}
                    >
                        <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span
                                    style={{
                                        fontFamily: 'ui-monospace, SFMono-Regular, monospace',
                                        fontSize: '16px',
                                        fontWeight: 800,
                                        color: 'var(--brand-primary)',
                                        letterSpacing: '-0.01em',
                                    }}
                                >
                                    #{detail?.ticketNo || '...'}
                                </span>
                                {statusLabel && (
                                    <span
                                        style={{
                                            fontSize: '11px',
                                            fontWeight: 700,
                                            padding: '2px 9px',
                                            borderRadius: '999px',
                                            background: `${statusColor}20`,
                                            color: statusColor,
                                            border: `1px solid ${statusColor}44`,
                                        }}
                                    >
                                        {statusLabel}
                                    </span>
                                )}
                                {detail?.priority && (
                                    <span className={`badge badge-priority-${detail.priority}`} style={{ fontSize: '10.5px' }}>
                                        {PRIORITY_LABELS[detail.priority as keyof typeof PRIORITY_LABELS]}
                                    </span>
                                )}
                                {detail?.hasWarranty && (
                                    <span
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '4px',
                                            fontSize: '11px',
                                            fontWeight: 700,
                                            padding: '2px 8px',
                                            borderRadius: '999px',
                                            background: 'rgba(16, 185, 129, 0.14)',
                                            color: '#10b981',
                                            border: '1px solid rgba(16, 185, 129, 0.35)',
                                        }}
                                    >
                                        <ShieldCheck size={12} />
                                        Servis Garantili
                                    </span>
                                )}
                            </div>

                            {detail && (
                                <div
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '12px',
                                        flexWrap: 'wrap',
                                        marginTop: '6px',
                                        fontSize: '13px',
                                        color: 'var(--text-secondary)',
                                    }}
                                >
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                        <Tv size={14} style={{ color: 'var(--brand-primary)' }} />
                                        {detail.brand?.name} {detail.model}
                                    </span>
                                    {detail.serialNo && (
                                        <span style={{ fontSize: '11.5px', fontFamily: 'monospace', color: 'var(--text-tertiary)' }}>
                                            SN: {detail.serialNo}
                                        </span>
                                    )}
                                    <span style={{ color: 'var(--border-secondary)' }}>•</span>
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                        <User size={13} style={{ color: 'var(--text-tertiary)' }} />
                                        <strong style={{ color: 'var(--text-primary)' }}>{contact?.name || '-'}</strong>
                                        <span
                                            style={{
                                                fontSize: '10px',
                                                fontWeight: 700,
                                                padding: '1px 6px',
                                                borderRadius: '4px',
                                                background: isRepairer ? 'rgba(245, 158, 11, 0.15)' : 'rgba(59, 130, 246, 0.14)',
                                                color: isRepairer ? '#f59e0b' : 'var(--brand-primary)',
                                            }}
                                        >
                                            {isRepairer ? 'Tamirci' : 'Bireysel'}
                                        </span>
                                    </span>
                                </div>
                            )}
                        </div>

                        {/* Top Actions */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                            {detail && (
                                <Link
                                    href={`/tickets/${detail.id}`}
                                    target="_blank"
                                    className="btn btn-secondary btn-sm"
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px', fontWeight: 600 }}
                                >
                                    <span>Fişe Git</span>
                                    <ExternalLink size={13} />
                                </Link>
                            )}
                            {onEditOperation && (
                                <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    onClick={() => {
                                        onClose();
                                        onEditOperation();
                                    }}
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px', fontWeight: 600 }}
                                >
                                    <Edit3 size={13} />
                                    <span>Revize Et</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={onClose}
                                aria-label="Kapat"
                                style={{
                                    width: '32px',
                                    height: '32px',
                                    borderRadius: '8px',
                                    border: '1px solid var(--border-primary)',
                                    background: 'var(--bg-tertiary)',
                                    color: 'var(--text-secondary)',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    cursor: 'pointer',
                                }}
                            >
                                <X size={16} />
                            </button>
                        </div>
                    </div>

                    {/* Body */}
                    <div style={{ flex: 1, overflowY: 'auto', padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
                        {loading ? (
                            <div style={{ padding: '48px 16px', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '13.5px' }}>
                                <div className="spinner" style={{ margin: '0 auto 12px' }} />
                                Tamir detayları ve fotoğraflar yükleniyor...
                            </div>
                        ) : error ? (
                            <div style={{ padding: '16px', borderRadius: '10px', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', fontSize: '13px' }}>
                                {error}
                            </div>
                        ) : !detail ? (
                            <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                                Kayıt bulunamadı.
                            </div>
                        ) : (
                            <>
                                {/* Summary Strip */}
                                <div
                                    style={{
                                        display: 'grid',
                                        gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                                        gap: '10px',
                                    }}
                                >
                                    <div style={{ padding: '10px 13px', borderRadius: '10px', background: 'var(--bg-secondary)', border: '1px solid var(--border-primary)' }}>
                                        <div style={{ fontSize: '10.5px', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                            Talep Türü
                                        </div>
                                        <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '3px' }}>
                                            {REQUEST_TYPE_LABELS[detail.requestType as keyof typeof REQUEST_TYPE_LABELS] || detail.requestType}
                                        </div>
                                    </div>

                                    <div style={{ padding: '10px 13px', borderRadius: '10px', background: 'var(--bg-secondary)', border: '1px solid var(--border-primary)' }}>
                                        <div style={{ fontSize: '10.5px', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                            Kayıt Tarihi
                                        </div>
                                        <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', marginTop: '3px' }}>
                                            {formatDateTime(detail.createdAt)}
                                        </div>
                                    </div>

                                    <div style={{ padding: '10px 13px', borderRadius: '10px', background: 'var(--bg-secondary)', border: '1px solid var(--border-primary)' }}>
                                        <div style={{ fontSize: '10.5px', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                            Toplam Tutar
                                        </div>
                                        <div style={{ fontSize: '14px', fontWeight: 800, color: '#10b981', marginTop: '2px' }}>
                                            {formatAmount(detail.totalAmount)}
                                        </div>
                                    </div>

                                    <div style={{ padding: '10px 13px', borderRadius: '10px', background: 'var(--bg-secondary)', border: '1px solid var(--border-primary)' }}>
                                        <div style={{ fontSize: '10.5px', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                            İşlem / Fotoğraf
                                        </div>
                                        <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '3px' }}>
                                            {detail.operations.length} İşlem · {detail.photos.length} Foto
                                        </div>
                                    </div>
                                </div>

                                {/* Device Condition / Opening Note */}
                                {(detail.deviceCondition || detail.notes) && (
                                    <div style={{ display: 'grid', gridTemplateColumns: detail.deviceCondition && detail.notes ? '1fr 1fr' : '1fr', gap: '10px' }}>
                                        {detail.deviceCondition && (
                                            <div style={{ padding: '11px 14px', borderRadius: '10px', background: 'rgba(245, 158, 11, 0.09)', border: '1px solid rgba(245, 158, 11, 0.3)' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: 700, color: '#f59e0b', marginBottom: '4px' }}>
                                                    <AlertTriangle size={13} />
                                                    <span>Cihaz Hasar / Teslim Durumu</span>
                                                </div>
                                                <div style={{ fontSize: '12.5px', color: 'var(--text-primary)', whiteSpace: 'pre-wrap' }}>
                                                    {detail.deviceCondition}
                                                </div>
                                            </div>
                                        )}
                                        {detail.notes && (
                                            <div style={{ padding: '11px 14px', borderRadius: '10px', background: 'rgba(59, 130, 246, 0.08)', border: '1px solid rgba(59, 130, 246, 0.25)' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: 700, color: 'var(--brand-primary)', marginBottom: '4px' }}>
                                                    <FileText size={13} />
                                                    <span>Fiş Açılış Notu</span>
                                                </div>
                                                <div style={{ fontSize: '12.5px', color: 'var(--text-primary)', whiteSpace: 'pre-wrap' }}>
                                                    {detail.notes}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* SECTION 1: Performed Operations */}
                                <div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                                        <Wrench size={15} style={{ color: 'var(--brand-primary)' }} />
                                        <h4 style={{ margin: 0, fontSize: '13.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                            Yapılan İşlemler ({detail.operations.length})
                                        </h4>
                                    </div>

                                    {detail.operations.length === 0 ? (
                                        <div style={{ padding: '18px', borderRadius: '10px', background: 'var(--bg-secondary)', border: '1px dashed var(--border-primary)', textAlign: 'center', fontSize: '12.5px', color: 'var(--text-tertiary)' }}>
                                            Henüz işlem kaydı girilmemiş.
                                        </div>
                                    ) : (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                            {detail.operations.map((op) => {
                                                const isHighlighted = highlightedOperationId === op.id;
                                                const accent = OP_ACCENTS[op.operationType] || OP_ACCENTS.OTHER;
                                                const opLabel =
                                                    OPERATION_TYPE_LABELS[op.operationType as keyof typeof OPERATION_TYPE_LABELS] ||
                                                    op.operationType;

                                                return (
                                                    <div
                                                        key={op.id}
                                                        style={{
                                                            padding: '13px 15px',
                                                            borderRadius: '12px',
                                                            background: isHighlighted ? 'rgba(99, 102, 241, 0.08)' : 'var(--bg-secondary)',
                                                            border: isHighlighted
                                                                ? '1.5px solid var(--brand-primary)'
                                                                : '1px solid var(--border-primary)',
                                                        }}
                                                    >
                                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '8px' }}>
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                                                <span
                                                                    style={{
                                                                        fontSize: '11.5px',
                                                                        fontWeight: 700,
                                                                        padding: '3px 9px',
                                                                        borderRadius: '6px',
                                                                        background: accent.bg,
                                                                        border: `1px solid ${accent.border}`,
                                                                        color: accent.color,
                                                                    }}
                                                                >
                                                                    {opLabel}
                                                                </span>
                                                                <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                                                    👷 {op.performedBy?.name || 'Teknisyen'}
                                                                </span>
                                                            </div>
                                                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11.5px', color: 'var(--text-tertiary)' }}>
                                                                <Clock size={12} />
                                                                {formatDateTime(op.createdAt)}
                                                            </span>
                                                        </div>

                                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '12.5px' }}>
                                                            {op.installedProduct && (
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                                                    <Package size={13} style={{ color: '#38bdf8', flexShrink: 0 }} />
                                                                    <span style={{ color: 'var(--text-tertiary)' }}>Takılan Parça:</span>
                                                                    <strong style={{ color: '#38bdf8' }}>{op.installedProduct.name}</strong>
                                                                    {op.installedProduct.sku && (
                                                                        <span style={{ fontSize: '11px', fontFamily: 'monospace', color: 'var(--text-tertiary)' }}>
                                                                            ({op.installedProduct.sku})
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            )}
                                                            {op.removedPart && (
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                                                    <span style={{ color: 'var(--text-tertiary)' }}>Çıkan Parça / Panel:</span>
                                                                    <code
                                                                        style={{
                                                                            padding: '2px 7px',
                                                                            borderRadius: '5px',
                                                                            background: 'var(--bg-tertiary)',
                                                                            border: '1px solid var(--border-primary)',
                                                                            fontSize: '11.5px',
                                                                            color: 'var(--text-primary)',
                                                                        }}
                                                                    >
                                                                        {op.removedPart}
                                                                    </code>
                                                                </div>
                                                            )}
                                                            {op.notes && (
                                                                <div
                                                                    style={{
                                                                        marginTop: '4px',
                                                                        padding: '8px 10px',
                                                                        borderRadius: '8px',
                                                                        background: 'var(--bg-tertiary)',
                                                                        color: 'var(--text-secondary)',
                                                                        fontSize: '12px',
                                                                        whiteSpace: 'pre-wrap',
                                                                    }}
                                                                >
                                                                    📝 {op.notes}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>

                                {/* Accessories if any */}
                                {detail.accessories.length > 0 && (
                                    <div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                                            <ShoppingBag size={14} style={{ color: '#10b981' }} />
                                            <h4 style={{ margin: 0, fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                                Satılan Aksesuarlar ({detail.accessories.length})
                                            </h4>
                                        </div>
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                            {detail.accessories.map((acc) => (
                                                <div
                                                    key={acc.id}
                                                    style={{
                                                        padding: '7px 12px',
                                                        borderRadius: '8px',
                                                        background: 'var(--bg-secondary)',
                                                        border: '1px solid var(--border-primary)',
                                                        fontSize: '12px',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: '8px',
                                                    }}
                                                >
                                                    <strong>{acc.product?.name}</strong>
                                                    <span style={{ color: 'var(--text-tertiary)' }}>×{acc.quantity}</span>
                                                    <span style={{ color: '#10b981', fontWeight: 700 }}>{formatCurrency(acc.totalPrice)}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* Ticket Notes if any */}
                                {allNotes.length > 0 && (
                                    <div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                                            <FileText size={14} style={{ color: '#f59e0b' }} />
                                            <h4 style={{ margin: 0, fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                                Fiş Notları ({allNotes.length})
                                            </h4>
                                        </div>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                            {allNotes.map((n) => (
                                                <div
                                                    key={n.id}
                                                    style={{
                                                        padding: '9px 12px',
                                                        borderRadius: '8px',
                                                        background: 'var(--bg-secondary)',
                                                        border: '1px solid var(--border-primary)',
                                                        fontSize: '12.5px',
                                                    }}
                                                >
                                                    <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginBottom: '3px' }}>
                                                        <strong style={{ color: 'var(--text-secondary)' }}>{n.author}</strong> · {formatDateTime(n.createdAt)}
                                                    </div>
                                                    <div style={{ color: 'var(--text-primary)', whiteSpace: 'pre-wrap' }}>{n.content}</div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* SECTION 2: Photos Gallery */}
                                <div>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                            <Camera size={15} style={{ color: '#10b981' }} />
                                            <h4 style={{ margin: 0, fontSize: '13.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                                Çekilen Fotoğraflar ({detail.photos.length})
                                            </h4>
                                        </div>
                                        {detail.photos.length > 0 && (
                                            <span style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>
                                                Büyütmek için fotoğrafa tıklayın
                                            </span>
                                        )}
                                    </div>

                                    {detail.photos.length === 0 ? (
                                        <div
                                            style={{
                                                padding: '24px 16px',
                                                borderRadius: '12px',
                                                background: 'var(--bg-secondary)',
                                                border: '1px dashed var(--border-primary)',
                                                textAlign: 'center',
                                                color: 'var(--text-tertiary)',
                                                fontSize: '12.5px',
                                            }}
                                        >
                                            Bu fiş için henüz fotoğraf yüklenmemiş.
                                        </div>
                                    ) : (
                                        <div
                                            style={{
                                                display: 'grid',
                                                gridTemplateColumns: 'repeat(auto-fill, minmax(165px, 1fr))',
                                                gap: '12px',
                                            }}
                                        >
                                            {detail.photos.map((photo, idx) => {
                                                const meta = PHOTO_TYPE_LABELS[photo.type] || PHOTO_TYPE_LABELS.OTHER;
                                                return (
                                                    <div
                                                        key={photo.id}
                                                        onClick={() => setLightboxIdx(idx)}
                                                        style={{
                                                            borderRadius: '12px',
                                                            overflow: 'hidden',
                                                            border: '1px solid var(--border-primary)',
                                                            background: 'var(--bg-secondary)',
                                                            cursor: 'pointer',
                                                            transition: 'transform 0.15s ease, border-color 0.15s ease',
                                                        }}
                                                        onMouseEnter={(e) => {
                                                            e.currentTarget.style.transform = 'translateY(-2px)';
                                                            e.currentTarget.style.borderColor = 'var(--brand-primary)';
                                                        }}
                                                        onMouseLeave={(e) => {
                                                            e.currentTarget.style.transform = 'none';
                                                            e.currentTarget.style.borderColor = 'var(--border-primary)';
                                                        }}
                                                    >
                                                        <div style={{ position: 'relative', aspectRatio: '4 / 3', background: '#0b0f19', overflow: 'hidden' }}>
                                                            <img
                                                                src={photo.url}
                                                                alt={meta.label}
                                                                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                                            />
                                                            <span
                                                                style={{
                                                                    position: 'absolute',
                                                                    top: '7px',
                                                                    left: '7px',
                                                                    fontSize: '10px',
                                                                    fontWeight: 700,
                                                                    padding: '2px 7px',
                                                                    borderRadius: '999px',
                                                                    background: 'rgba(10, 14, 24, 0.78)',
                                                                    color: meta.color,
                                                                    border: `1px solid ${meta.color}66`,
                                                                }}
                                                            >
                                                                {meta.label}
                                                            </span>
                                                            <span
                                                                style={{
                                                                    position: 'absolute',
                                                                    bottom: '7px',
                                                                    right: '7px',
                                                                    width: '26px',
                                                                    height: '26px',
                                                                    borderRadius: '50%',
                                                                    background: 'rgba(10, 14, 24, 0.72)',
                                                                    color: '#ffffff',
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    justifyContent: 'center',
                                                                }}
                                                            >
                                                                <ZoomIn size={13} />
                                                            </span>
                                                        </div>
                                                        <div style={{ padding: '7px 10px', fontSize: '11px', color: 'var(--text-tertiary)' }}>
                                                            <div style={{ fontWeight: 600, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                                {photo.uploadedBy?.name || 'Personel'}
                                                            </div>
                                                            <div style={{ fontSize: '10px', marginTop: '1px' }}>
                                                                {formatDateTime(photo.createdAt)}
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            </>
                        )}
                    </div>
                </div>
            </div>

            {/* Fullscreen Lightbox */}
            {lightboxIdx !== null && detail && detail.photos[lightboxIdx] && (
                <div
                    onClick={() => setLightboxIdx(null)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(0, 0, 0, 0.92)',
                        zIndex: 1200,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '20px',
                    }}
                >
                    {/* Lightbox Top Bar */}
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            position: 'fixed',
                            top: '16px',
                            left: '20px',
                            right: '20px',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            color: '#ffffff',
                        }}
                    >
                        <div style={{ fontSize: '13.5px', fontWeight: 600 }}>
                            {lightboxIdx + 1} / {detail.photos.length} ·{' '}
                            {(PHOTO_TYPE_LABELS[detail.photos[lightboxIdx].type] || PHOTO_TYPE_LABELS.OTHER).label} ·{' '}
                            <span style={{ color: '#94a3b8', fontWeight: 400 }}>
                                {detail.photos[lightboxIdx].uploadedBy?.name || 'Personel'} ({formatDateTime(detail.photos[lightboxIdx].createdAt)})
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setLightboxIdx(null)}
                            style={{
                                width: '36px',
                                height: '36px',
                                borderRadius: '50%',
                                border: '1px solid rgba(255,255,255,0.2)',
                                background: 'rgba(255,255,255,0.1)',
                                color: '#ffffff',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}
                        >
                            <X size={18} />
                        </button>
                    </div>

                    {/* Image */}
                    <img
                        src={detail.photos[lightboxIdx].url}
                        alt="Tamir Fotoğrafı"
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            maxWidth: '90vw',
                            maxHeight: '82vh',
                            objectFit: 'contain',
                            borderRadius: '10px',
                            boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
                        }}
                    />

                    {/* Prev / Next */}
                    {detail.photos.length > 1 && (
                        <>
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setLightboxIdx((lightboxIdx - 1 + detail.photos.length) % detail.photos.length);
                                }}
                                style={{
                                    position: 'fixed',
                                    left: '20px',
                                    top: '50%',
                                    transform: 'translateY(-50%)',
                                    width: '44px',
                                    height: '44px',
                                    borderRadius: '50%',
                                    border: '1px solid rgba(255,255,255,0.25)',
                                    background: 'rgba(15, 23, 42, 0.75)',
                                    color: '#ffffff',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                }}
                            >
                                <ChevronLeft size={22} />
                            </button>
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setLightboxIdx((lightboxIdx + 1) % detail.photos.length);
                                }}
                                style={{
                                    position: 'fixed',
                                    right: '20px',
                                    top: '50%',
                                    transform: 'translateY(-50%)',
                                    width: '44px',
                                    height: '44px',
                                    borderRadius: '50%',
                                    border: '1px solid rgba(255,255,255,0.25)',
                                    background: 'rgba(15, 23, 42, 0.75)',
                                    color: '#ffffff',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                }}
                            >
                                <ChevronRight size={22} />
                            </button>
                        </>
                    )}
                </div>
            )}
        </>
    );
}
