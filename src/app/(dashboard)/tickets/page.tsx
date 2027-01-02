'use client';

import { useState, useEffect, useTransition, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { getTickets } from '@/actions/tickets';
import { STATUS_LABELS, STATUS_COLORS } from '@/lib/state-machine';
import { CUSTOMER_TYPE_LABELS, REQUEST_TYPE_LABELS, PRIORITY_LABELS, formatDate, formatCurrency, getLocalDateString } from '@/lib/constants';

type Ticket = Awaited<ReturnType<typeof getTickets>>[0];

const STATUS_FILTERS = [
    { value: 'OPEN', label: 'Açık İşler' },
    { value: 'ALL', label: 'Tümü' },
    { value: 'SERVIS_ISTENDI', label: 'Servis İstendi' },
    { value: 'TESLIM_ALINDI', label: 'Teslim Alındı' },
    { value: 'TEKNISYENE_VERILDI', label: 'Teknisyene Verildi' },
    { value: 'REPAIR_DONE', label: 'Tamir Tamamlananlar' },
    { value: 'TAMIR_TAMAMLANDI', label: 'Teslimat Bekliyor' },
    { value: 'TESLIMAT_SERVIS_ISTENDI', label: 'Teslimat Servis İstendi' },
    { value: 'TESLIM_EDILDI', label: 'Teslim Edildi' },
    { value: 'ODEME_BEKLIYOR', label: 'Ödeme Bekliyor' },
    { value: 'TAMAMLANDI', label: 'Tamamlandı' },
];

function TicketsContent() {
    const searchParams = useSearchParams();
    const statusParam = searchParams.get('status');
    const dateParam = searchParams.get('date');
    const startParam = searchParams.get('startDate');
    const endParam = searchParams.get('endDate');

    const [tickets, setTickets] = useState<Ticket[]>([]);
    const [statusFilter, setStatusFilter] = useState(statusParam || 'OPEN');
    const [search, setSearch] = useState('');
    const [startDate, setStartDate] = useState(
        dateParam === 'today' ? getLocalDateString(new Date()) : (startParam || '')
    );
    const [endDate, setEndDate] = useState(
        dateParam === 'today' ? getLocalDateString(new Date()) : (endParam || '')
    );
    const [isPending, startTransition] = useTransition();
    const [initialLoading, setInitialLoading] = useState(true);

    // Sync with query params changes
    useEffect(() => {
        if (statusParam) {
            setStatusFilter(statusParam);
        }
        if (dateParam === 'today') {
            const todayStr = getLocalDateString(new Date());
            setStartDate(todayStr);
            setEndDate(todayStr);
        } else {
            if (startParam) setStartDate(startParam);
            if (endParam) setEndDate(endParam);
        }
    }, [statusParam, dateParam, startParam, endParam]);

    const loadTickets = (isFirst = false) => {
        if (isFirst) setInitialLoading(true);
        startTransition(async () => {
            try {
                const data = await getTickets({
                    status: statusFilter,
                    search: search.trim() || undefined,
                    startDate: startDate || undefined,
                    endDate: endDate || undefined,
                });
                setTickets(data);
            } catch (err: any) {
                // If a new Vercel deployment happened while this tab was open,
                // Server Action hash might be stale. Reload page so client gets latest build.
                if (err?.message?.includes('Failed to find Server Action') || err?.message?.includes('older or newer deployment')) {
                    window.location.reload();
                } else {
                    console.error('Error loading tickets:', err);
                }
            } finally {
                setInitialLoading(false);
            }
        });
    };

    useEffect(() => {
        loadTickets(tickets.length === 0);
    }, [statusFilter, startDate, endDate]);

    useEffect(() => {
        const timer = setTimeout(() => {
            if (search.length === 0 || search.length >= 2) {
                loadTickets(false);
            }
        }, 300);
        return () => clearTimeout(timer);
    }, [search]);

    // Auto refresh every 15 seconds
    useEffect(() => {
        const interval = setInterval(() => loadTickets(false), 15000);
        return () => clearInterval(interval);
    }, [statusFilter, search, startDate, endDate]);

    return (
        <div>
            <div className="page-header">
                <div>
                    <h1 className="page-title">Tamir Fişleri</h1>
                    <p className="page-subtitle">{tickets.length} kayıt</p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
                    {/* Date Range Picker */}
                    <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        background: 'var(--bg-secondary)',
                        padding: '4px 8px',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--border-primary)',
                    }}>
                        <span style={{ fontSize: 'var(--font-size-xs)', fontWeight: 600, color: 'var(--text-tertiary)' }}>📅 Tarih:</span>
                        <input
                            type="date"
                            className="form-input"
                            style={{ width: '130px', padding: '4px 8px', fontSize: 'var(--font-size-xs)' }}
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            title="Başlangıç Tarihi"
                        />
                        <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>-</span>
                        <input
                            type="date"
                            className="form-input"
                            style={{ width: '130px', padding: '4px 8px', fontSize: 'var(--font-size-xs)' }}
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            title="Bitiş Tarihi"
                        />
                        {(startDate || endDate) && (
                            <button
                                type="button"
                                className="btn btn-ghost btn-xs"
                                onClick={() => { setStartDate(''); setEndDate(''); }}
                                title="Filtreyi Temizle (Tümü)"
                                style={{ padding: '2px 6px', fontSize: '11px', color: 'var(--color-danger)' }}
                            >
                                ✕ Tüm Fişler
                            </button>
                        )}
                    </div>

                    {isPending && (
                        <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            fontSize: 'var(--font-size-xs)',
                            color: '#60a5fa',
                            background: 'rgba(59, 130, 246, 0.15)',
                            border: '1px solid rgba(59, 130, 246, 0.3)',
                            padding: '4px 10px',
                            borderRadius: 'var(--radius-pill)',
                            fontWeight: 600,
                        }}>
                            <span className="spinner" style={{ width: '12px', height: '12px', borderWidth: '2px' }} />
                            Güncelleniyor...
                        </span>
                    )}
                    <Link href="/tickets/new" className="btn btn-primary">
                        ➕ Yeni Fiş
                    </Link>
                </div>
            </div>

            {/* Filters */}
            <div className="filter-bar">
                {STATUS_FILTERS.map((f) => (
                    <button
                        key={f.value}
                        className={`filter-pill ${statusFilter === f.value ? 'active' : ''}`}
                        onClick={() => setStatusFilter(f.value)}
                    >
                        {f.label}
                    </button>
                ))}
            </div>

            {/* Search */}
            <div style={{ marginBottom: 'var(--space-4)' }}>
                <input
                    type="text"
                    className="form-input"
                    placeholder="🔍 Fiş no, müşteri adı, model ara..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                />
            </div>

            {/* Content */}
            {initialLoading ? (
                <div className="loading-container" style={{ padding: 'var(--space-8)' }}>
                    <div className="spinner spinner-lg" />
                    <div style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-secondary)', marginTop: 'var(--space-2)' }}>
                        Fişler yükleniyor...
                    </div>
                </div>
            ) : tickets.length === 0 ? (
                <div className="empty-state">
                    <div className="empty-state-icon">📋</div>
                    <div className="empty-state-title">Kayıt bulunamadı</div>
                    <p>Filtreleri değiştirin veya yeni fiş oluşturun.</p>
                </div>
            ) : (
                <div className="table-container" style={{ opacity: isPending ? 0.75 : 1, transition: 'opacity 0.2s' }}>
                    <table className="table table-clickable">
                        <thead>
                            <tr>
                                <th>Fiş No</th>
                                <th>Müşteri/Tamirci</th>
                                <th>Cihaz</th>
                                <th>Talep</th>
                                <th>Tamir Durumu</th>
                                <th>Tür</th>
                                <th>Öncelik</th>
                                <th>Durum</th>
                                <th>Tarih</th>
                                <th>Tutar</th>
                            </tr>
                        </thead>
                        <tbody>
                            {tickets.map((ticket, index) => {
                                const statusColor = STATUS_COLORS[ticket.status] || '#6B7280';
                                const isUnpaid = ticket.closedWithoutPayment;
                                const isEven = index % 2 === 0;

                                const rowBg = isUnpaid
                                    ? (isEven ? 'rgba(239, 68, 68, 0.22)' : 'rgba(239, 68, 68, 0.16)')
                                    : isEven
                                        ? `linear-gradient(90deg, ${statusColor}33 0%, ${statusColor}22 50%, ${statusColor}18 100%)`
                                        : `linear-gradient(90deg, ${statusColor}28 0%, ${statusColor}18 50%, ${statusColor}12 100%)`;

                                return (
                                    <tr
                                        key={ticket.id}
                                        onClick={() => window.location.href = `/tickets/${ticket.id}`}
                                        className={`ticket-row ${isUnpaid ? 'ticket-unpaid' : ''}`}
                                        style={{
                                            borderLeft: `5px solid ${isUnpaid ? 'var(--color-danger)' : statusColor}`,
                                            background: rowBg,
                                        }}
                                    >
                                        <td style={{ fontWeight: 700, fontFamily: 'monospace', letterSpacing: '0.02em' }}>
                                            {ticket.ticketNo}
                                            {ticket._count?.serviceRecords > 0 && <span title="Servis Talebi Var"> 🚗</span>}
                                        </td>
                                        <td>
                                            <div style={{ fontWeight: 600 }}>
                                                {ticket.customer?.name || ticket.repairer?.name || '-'}
                                            </div>
                                            <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>
                                                {ticket.customer?.phone || ticket.repairer?.phone || ''}
                                            </div>
                                        </td>
                                        <td>
                                            <div style={{ fontWeight: 500 }}>{ticket.brand?.name}</div>
                                            <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>{ticket.model}</div>
                                        </td>
                                        <td style={{ fontSize: 'var(--font-size-xs)' }}>
                                            {ticket.hasWarranty && (
                                                <div style={{ marginBottom: '2px' }}>
                                                    <span
                                                        style={{
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: '3px',
                                                            fontSize: '10px',
                                                            fontWeight: 700,
                                                            padding: '1px 6px',
                                                            borderRadius: '4px',
                                                            background: 'rgba(16, 185, 129, 0.16)',
                                                            color: '#059669',
                                                            border: '1px solid rgba(16, 185, 129, 0.35)',
                                                            whiteSpace: 'nowrap',
                                                            lineHeight: '14px',
                                                        }}
                                                    >
                                                        🛡️ Servis Garantili
                                                    </span>
                                                </div>
                                            )}
                                            <div>{REQUEST_TYPE_LABELS[ticket.requestType]}</div>
                                        </td>
                                        <td>
                                            {ticket.status === 'IPTAL'
                                                ? <span style={{ color: 'var(--color-danger)', fontWeight: 600, fontSize: 'var(--font-size-sm)' }}>❌ İptal</span>
                                                : ((ticket._count?.operations || 0) > 0 || ['TAMIR_TAMAMLANDI', 'TESLIMAT_SERVIS_ISTENDI', 'TESLIM_EDILDI', 'ODEME_BEKLIYOR', 'TAMAMLANDI'].includes(ticket.status))
                                                    ? <span style={{ color: 'var(--color-success)', fontWeight: 600, fontSize: 'var(--font-size-sm)' }}>✅ Bitti</span>
                                                    : <span style={{ color: 'var(--color-warning)', fontWeight: 600, fontSize: 'var(--font-size-sm)' }}>⏳ Devam</span>}
                                        </td>
                                        <td>
                                            {CUSTOMER_TYPE_LABELS[ticket.customerType as 'INDIVIDUAL' | 'REPAIRER']}
                                        </td>
                                        <td>
                                            <span className={`badge badge-priority-${ticket.priority}`}>
                                                {PRIORITY_LABELS[ticket.priority]}
                                            </span>
                                        </td>
                                        <td>
                                            <span
                                                className="badge"
                                                style={{
                                                    background: `${statusColor}33`,
                                                    color: statusColor,
                                                    border: `1px solid ${statusColor}66`,
                                                    fontWeight: 700,
                                                    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.25)',
                                                    whiteSpace: 'nowrap',
                                                }}
                                            >
                                                {STATUS_LABELS[ticket.status]}
                                            </span>
                                        </td>
                                        <td style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>
                                            {formatDate(ticket.createdAt)}
                                        </td>
                                        <td style={{ fontWeight: 600 }}>
                                            {Number(ticket.totalAmount) > 0 ? (
                                                (ticket as any).currency === 'USD' ? (
                                                    <span style={{ color: '#059669', fontWeight: 600 }}>$ {Number(ticket.totalAmount).toLocaleString('tr-TR')}</span>
                                                ) : (
                                                    formatCurrency(Number(ticket.totalAmount))
                                                )
                                            ) : '-'}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}

export default function TicketsPage() {
    return (
        <Suspense fallback={
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '300px', gap: '12px' }}>
                <div className="spinner" />
                <span style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>Fişler yükleniyor...</span>
            </div>
        }>
            <TicketsContent />
        </Suspense>
    );
}
