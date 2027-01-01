'use client';

import { useState, useEffect, useMemo } from 'react';
import { REQUEST_TYPE_LABELS } from '@/lib/constants';
import { STATUS_LABELS, STATUS_COLORS } from '@/lib/state-machine';

interface BulkPrintModalProps {
    isOpen: boolean;
    onClose: () => void;
    records: any[];
    personnelList: any[];
    dateStr: string;
}

interface BulkDeviceEntry {
    ticketId: string;
    ticketNo: string;
    recordType: 'PICKUP' | 'DELIVERY';
    assignedPersonnelId: string | null;
    assignedPersonnelName: string;
    customerName: string;
    customerType: 'INDIVIDUAL' | 'REPAIRER';
    brandName: string;
    model: string;
    requestType: string;
    status: string;
    hasWarranty: boolean;
}

export default function BulkPrintModal({
    isOpen,
    onClose,
    records,
    personnelList,
    dateStr,
}: BulkPrintModalProps) {
    const [typeFilter, setTypeFilter] = useState<'ALL' | 'PICKUP' | 'DELIVERY'>('ALL');
    const [personnelFilter, setPersonnelFilter] = useState<string>('ALL');
    const [selectedTicketIds, setSelectedTicketIds] = useState<string[]>([]);

    // Deduplicate tickets in exact daily-planning order (exclude manual TASK items without tickets)
    const allDevices = useMemo<BulkDeviceEntry[]>(() => {
        const seen = new Set<string>();
        const list: BulkDeviceEntry[] = [];

        for (const r of records || []) {
            if (r.type === 'TASK' || !r.ticket?.id) continue;
            if (r.status === 'CANCELLED') continue;
            if (seen.has(r.ticket.id)) continue;
            seen.add(r.ticket.id);

            const contact = r.ticket.customer || r.ticket.repairer;
            list.push({
                ticketId: r.ticket.id,
                ticketNo: r.ticket.ticketNo || '-',
                recordType: r.type === 'DELIVERY' ? 'DELIVERY' : 'PICKUP',
                assignedPersonnelId: r.assignedPersonnelId || null,
                assignedPersonnelName: r.assignedPersonnel?.name || 'Atanmamış',
                customerName: contact?.name || 'Müşteri',
                customerType: r.ticket.customerType === 'REPAIRER' ? 'REPAIRER' : 'INDIVIDUAL',
                brandName: r.ticket.brand?.name || '',
                model: r.ticket.model || '',
                requestType: r.ticket.requestType || '',
                status: r.ticket.status || '',
                hasWarranty: Boolean(r.ticket.hasWarranty),
            });
        }

        return list;
    }, [records]);

    // Visible devices based on modal filters
    const visibleDevices = useMemo(() => {
        return allDevices.filter((d) => {
            if (typeFilter !== 'ALL' && d.recordType !== typeFilter) return false;
            if (personnelFilter !== 'ALL' && d.assignedPersonnelId !== personnelFilter) return false;
            return true;
        });
    }, [allDevices, typeFilter, personnelFilter]);

    // Reset filters and select ALL devices whenever modal opens
    useEffect(() => {
        if (!isOpen) return;
        setTypeFilter('ALL');
        setPersonnelFilter('ALL');
        setSelectedTicketIds(allDevices.map((d) => d.ticketId));
    }, [isOpen, allDevices]);

    // When type or personnel filter changes, auto-select all visible devices so user gets what they filtered
    const handleTypeFilterChange = (nextType: 'ALL' | 'PICKUP' | 'DELIVERY') => {
        setTypeFilter(nextType);
        const matching = allDevices.filter((d) => {
            if (nextType !== 'ALL' && d.recordType !== nextType) return false;
            if (personnelFilter !== 'ALL' && d.assignedPersonnelId !== personnelFilter) return false;
            return true;
        });
        setSelectedTicketIds(matching.map((d) => d.ticketId));
    };

    const handlePersonnelFilterChange = (nextPersonnel: string) => {
        setPersonnelFilter(nextPersonnel);
        const matching = allDevices.filter((d) => {
            if (typeFilter !== 'ALL' && d.recordType !== typeFilter) return false;
            if (nextPersonnel !== 'ALL' && d.assignedPersonnelId !== nextPersonnel) return false;
            return true;
        });
        setSelectedTicketIds(matching.map((d) => d.ticketId));
    };

    const selectedSet = useMemo(() => new Set(selectedTicketIds), [selectedTicketIds]);

    // Preserve display order of selected visible devices
    const orderedSelectedIds = useMemo(
        () => visibleDevices.filter((d) => selectedSet.has(d.ticketId)).map((d) => d.ticketId),
        [visibleDevices, selectedSet]
    );

    const allVisibleSelected =
        visibleDevices.length > 0 && orderedSelectedIds.length === visibleDevices.length;

    const toggleOne = (ticketId: string) => {
        setSelectedTicketIds((prev) =>
            prev.includes(ticketId) ? prev.filter((id) => id !== ticketId) : [...prev, ticketId]
        );
    };

    const toggleAllVisible = () => {
        if (allVisibleSelected) {
            const visibleSet = new Set(visibleDevices.map((d) => d.ticketId));
            setSelectedTicketIds((prev) => prev.filter((id) => !visibleSet.has(id)));
        } else {
            const next = new Set(selectedTicketIds);
            visibleDevices.forEach((d) => next.add(d.ticketId));
            setSelectedTicketIds(Array.from(next));
        }
    };

    const openBulkPrint = (format: 'roll' | 'a4') => {
        if (orderedSelectedIds.length === 0) return;
        const idsParam = encodeURIComponent(orderedSelectedIds.join(','));
        window.open(`/print/tickets/bulk?ids=${idsParam}&format=${format}&autoPrint=1`, '_blank');
    };

    if (!isOpen) return null;

    const formattedDate = (() => {
        try {
            return new Date(`${dateStr}T12:00:00`).toLocaleDateString('tr-TR', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
            });
        } catch {
            return dateStr;
        }
    })();

    const pickupCount = allDevices.filter((d) => d.recordType === 'PICKUP').length;
    const deliveryCount = allDevices.filter((d) => d.recordType === 'DELIVERY').length;

    return (
        <div className="modal-overlay" onClick={onClose} style={{ zIndex: 9999 }}>
            <div
                className="modal"
                onClick={(e) => e.stopPropagation()}
                style={{
                    maxWidth: '760px',
                    width: '95vw',
                    maxHeight: '90vh',
                    display: 'flex',
                    flexDirection: 'column',
                    padding: 0,
                    overflow: 'hidden',
                }}
            >
                {/* Header */}
                <div
                    className="modal-header"
                    style={{
                        padding: '14px 20px',
                        borderBottom: '1px solid var(--border-primary)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        background: 'var(--bg-secondary)',
                    }}
                >
                    <div>
                        <h3 className="modal-title" style={{ margin: 0, fontSize: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span>🏷️</span>
                            <span>Toplu Çıktı Al — Fiş &amp; Rulo Etiket</span>
                        </h3>
                        <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', marginTop: '2px' }}>
                            {formattedDate} · Servisteki {allDevices.length} cihaz (istenmeyenleri listeden çıkarabilirsiniz)
                        </div>
                    </div>
                    <button className="modal-close" onClick={onClose} aria-label="Kapat">
                        ✕
                    </button>
                </div>

                {/* Filters & Select All Bar */}
                <div
                    style={{
                        padding: '12px 20px',
                        borderBottom: '1px solid var(--border-primary)',
                        background: 'var(--bg-primary)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '10px',
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <button
                            type="button"
                            className={`btn btn-sm ${typeFilter === 'ALL' ? 'btn-primary' : 'btn-secondary'}`}
                            style={{ fontSize: '11.5px', padding: '4px 10px' }}
                            onClick={() => handleTypeFilterChange('ALL')}
                        >
                            Tümü ({allDevices.length})
                        </button>
                        <button
                            type="button"
                            className={`btn btn-sm ${typeFilter === 'PICKUP' ? 'btn-primary' : 'btn-secondary'}`}
                            style={{ fontSize: '11.5px', padding: '4px 10px' }}
                            onClick={() => handleTypeFilterChange('PICKUP')}
                        >
                            📥 Alınacak ({pickupCount})
                        </button>
                        <button
                            type="button"
                            className={`btn btn-sm ${typeFilter === 'DELIVERY' ? 'btn-primary' : 'btn-secondary'}`}
                            style={{ fontSize: '11.5px', padding: '4px 10px' }}
                            onClick={() => handleTypeFilterChange('DELIVERY')}
                        >
                            📤 Verilecek ({deliveryCount})
                        </button>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        {personnelList.length > 0 && (
                            <select
                                className="form-select"
                                value={personnelFilter}
                                onChange={(e) => handlePersonnelFilterChange(e.target.value)}
                                style={{ fontSize: '12px', padding: '4px 8px', minHeight: '30px', width: 'auto' }}
                            >
                                <option value="ALL">👤 Tüm Personeller</option>
                                {personnelList.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.name}
                                    </option>
                                ))}
                            </select>
                        )}

                        <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={toggleAllVisible}
                            disabled={visibleDevices.length === 0}
                            style={{
                                fontSize: '12px',
                                fontWeight: 600,
                                color: 'var(--brand-primary)',
                                padding: '4px 8px',
                            }}
                        >
                            {allVisibleSelected ? '☐ Tümünü Kaldır' : '☑ Tümünü Seç'}
                        </button>
                    </div>
                </div>

                {/* Device Checklist */}
                <div style={{ flex: 1, overflowY: 'auto', padding: '14px 20px' }}>
                    {visibleDevices.length === 0 ? (
                        <div
                            style={{
                                padding: '36px 16px',
                                textAlign: 'center',
                                color: 'var(--text-tertiary)',
                                fontSize: '13.5px',
                                border: '1px dashed var(--border-primary)',
                                borderRadius: '10px',
                            }}
                        >
                            Bu tarih ve filtre için yazdırılacak servis cihazı bulunmuyor.
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {visibleDevices.map((d, idx) => {
                                const isChecked = selectedSet.has(d.ticketId);
                                const statusColor = STATUS_COLORS[d.status as keyof typeof STATUS_COLORS] || '#64748b';
                                const statusLabel = STATUS_LABELS[d.status as keyof typeof STATUS_LABELS] || d.status;
                                const reqLabel =
                                    REQUEST_TYPE_LABELS[d.requestType as keyof typeof REQUEST_TYPE_LABELS] ||
                                    d.requestType;

                                return (
                                    <label
                                        key={d.ticketId}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '12px',
                                            padding: '10px 14px',
                                            borderRadius: '10px',
                                            cursor: 'pointer',
                                            border: isChecked
                                                ? '1.5px solid var(--brand-primary)'
                                                : '1px solid var(--border-primary)',
                                            background: isChecked
                                                ? 'rgba(59, 130, 246, 0.06)'
                                                : 'var(--bg-secondary)',
                                            opacity: isChecked ? 1 : 0.58,
                                            transition: 'all 0.12s ease',
                                        }}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={isChecked}
                                            onChange={() => toggleOne(d.ticketId)}
                                            style={{ width: '17px', height: '17px', cursor: 'pointer', flexShrink: 0 }}
                                        />

                                        <span
                                            style={{
                                                width: '22px',
                                                height: '22px',
                                                borderRadius: '6px',
                                                background: 'var(--bg-tertiary)',
                                                color: 'var(--text-secondary)',
                                                fontSize: '11px',
                                                fontWeight: 700,
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                flexShrink: 0,
                                            }}
                                        >
                                            {idx + 1}
                                        </span>

                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                                <span style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '13.5px', color: 'var(--brand-primary)' }}>
                                                    {d.ticketNo}
                                                </span>
                                                <span className={`badge ${d.recordType === 'PICKUP' ? 'badge-info' : 'badge-success'}`} style={{ fontSize: '10px' }}>
                                                    {d.recordType === 'PICKUP' ? '📥 Alınacak' : '📤 Verilecek'}
                                                </span>
                                                {d.hasWarranty && (
                                                    <span
                                                        className="badge"
                                                        style={{
                                                            background: 'rgba(16, 185, 129, 0.14)',
                                                            color: '#059669',
                                                            border: '1px solid rgba(16, 185, 129, 0.35)',
                                                            fontSize: '10px',
                                                            fontWeight: 700,
                                                        }}
                                                    >
                                                        🛡️ Garantili
                                                    </span>
                                                )}
                                                <span
                                                    className="badge"
                                                    style={{
                                                        background: `${statusColor}20`,
                                                        color: statusColor,
                                                        fontSize: '10px',
                                                    }}
                                                >
                                                    {statusLabel}
                                                </span>
                                            </div>

                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '3px', fontSize: '12.5px' }}>
                                                <strong style={{ color: 'var(--text-primary)' }}>{d.customerName}</strong>
                                                <span style={{ color: 'var(--text-tertiary)' }}>·</span>
                                                <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                                                    {d.brandName} {d.model}
                                                </span>
                                                <span style={{ color: 'var(--text-tertiary)' }}>·</span>
                                                <span style={{ color: 'var(--text-tertiary)', fontSize: '11.5px' }}>{reqLabel}</span>
                                            </div>
                                        </div>

                                        <div style={{ textAlign: 'right', flexShrink: 0, fontSize: '11.5px', color: 'var(--text-tertiary)' }}>
                                            👤 {d.assignedPersonnelName}
                                        </div>
                                    </label>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Footer: Separate Roll Label & A4 Receipt Bulk Print Actions */}
                <div
                    className="modal-footer"
                    style={{
                        padding: '12px 20px',
                        borderTop: '1px solid var(--border-primary)',
                        background: 'var(--bg-secondary)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px',
                    }}
                >
                    <div
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: '10px',
                            width: '100%',
                        }}
                    >
                        <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                            Seçili: <strong style={{ color: 'var(--brand-primary)', fontSize: '14px' }}>{orderedSelectedIds.length}</strong> / {visibleDevices.length} cihaz
                        </div>

                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
                                Kapat
                            </button>

                            <button
                                type="button"
                                className="btn btn-sm"
                                disabled={orderedSelectedIds.length === 0}
                                onClick={() => openBulkPrint('roll')}
                                style={{
                                    background: '#f59e0b',
                                    borderColor: '#d97706',
                                    color: '#ffffff',
                                    fontWeight: 700,
                                    padding: '8px 14px',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                }}
                                title="Seçili cihazların rulo etiketlerini sırayla tek seferde yazdır"
                            >
                                <span>🏷️</span>
                                <span>Rulo Etiket Yazdır ({orderedSelectedIds.length})</span>
                            </button>

                            <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                disabled={orderedSelectedIds.length === 0}
                                onClick={() => openBulkPrint('a4')}
                                style={{
                                    fontWeight: 700,
                                    padding: '8px 14px',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                }}
                                title="Seçili cihazların A4 servis fişlerini sırayla tek seferde yazdır"
                            >
                                <span>📄</span>
                                <span>A4 Fiş Yazdır ({orderedSelectedIds.length})</span>
                            </button>
                        </div>
                    </div>

                    <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', textAlign: 'right' }}>
                        💡 Etiket ve A4 fişler farklı yazıcılardan çıktığı için ayrı butonlarla sırayla yazdırılır — yazdırma penceresinde ilgili yazıcıyı seçebilirsiniz.
                    </div>
                </div>
            </div>
        </div>
    );
}
