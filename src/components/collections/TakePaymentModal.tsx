'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
    getUnpaidTicketsForCollections,
    type UnpaidPartyItem,
    type UnpaidTicketItem,
} from '@/actions/collections';
import { addPayment } from '@/actions/payments';
import { formatCurrency, formatDate, REQUEST_TYPE_LABELS } from '@/lib/constants';
import { STATUS_LABELS } from '@/lib/state-machine';

interface AccountOption {
    id: string;
    name: string;
    type: string;
    isActive?: boolean;
}

interface TakePaymentModalProps {
    isOpen: boolean;
    accounts: AccountOption[];
    onClose: () => void;
    onPaymentSuccess: () => void;
}

export default function TakePaymentModal({
    isOpen,
    accounts,
    onClose,
    onPaymentSuccess,
}: TakePaymentModalProps) {
    const [parties, setParties] = useState<UnpaidPartyItem[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [loadError, setLoadError] = useState('');

    // Step 1: Customer / Repairer selection
    const [searchQuery, setSearchQuery] = useState('');
    const [onlyWithDebt, setOnlyWithDebt] = useState(true);
    const [selectedPartyKey, setSelectedPartyKey] = useState<string | null>(null);

    // Step 2: Ticket selection
    const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);

    // Step 3: Payment details
    const [payMethod, setPayMethod] = useState<'CASH' | 'BANK_TRANSFER' | 'CREDIT_CARD'>('CASH');
    const [payAccountId, setPayAccountId] = useState('');
    const [payAmount, setPayAmount] = useState('');
    const [payNotes, setPayNotes] = useState('');
    const [payError, setPayError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const activeAccounts = useMemo(
        () => (accounts || []).filter((a) => a.isActive !== false),
        [accounts]
    );

    const pickDefaultAccountForMethod = (method: string) => {
        const matching = activeAccounts.filter((a) => a.type === method);
        if (matching.length === 1) return matching[0].id;
        return '';
    };

    const fetchParties = async (keepPartyKey?: string | null) => {
        setIsLoading(true);
        setLoadError('');
        try {
            const res = await getUnpaidTicketsForCollections();
            setParties(res.parties || []);

            if (keepPartyKey) {
                const updatedParty = (res.parties || []).find((p) => p.key === keepPartyKey);
                if (updatedParty && updatedParty.tickets.length > 0) {
                    setSelectedPartyKey(updatedParty.key);
                    if (updatedParty.tickets.length === 1) {
                        const t = updatedParty.tickets[0];
                        setSelectedTicketId(t.id);
                        setPayAmount(String(t.remaining));
                    } else {
                        setSelectedTicketId(null);
                        setPayAmount('');
                    }
                } else {
                    setSelectedPartyKey(null);
                    setSelectedTicketId(null);
                    setPayAmount('');
                }
            }
        } catch (err: any) {
            setLoadError(err?.message || 'Ödemesi alınmamış işler yüklenemedi.');
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        if (!isOpen) return;
        setSearchQuery('');
        setOnlyWithDebt(true);
        setSelectedPartyKey(null);
        setSelectedTicketId(null);
        setPayMethod('CASH');
        setPayAccountId(pickDefaultAccountForMethod('CASH'));
        setPayAmount('');
        setPayNotes('');
        setPayError('');
        setSuccessMsg('');
        fetchParties(null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const partiesWithDebtCount = useMemo(
        () => parties.filter((p) => p.unpaidCount > 0).length,
        [parties]
    );

    const filteredParties = useMemo(() => {
        const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
        return parties.filter((p) => {
            if (onlyWithDebt && !q && p.unpaidCount === 0) return false;
            if (!q) return true;
            const inName = p.name.toLocaleLowerCase('tr-TR').includes(q);
            const inPhone = (p.phone || '').replace(/\s+/g, '').includes(q.replace(/\s+/g, ''));
            const inTicket = p.tickets.some(
                (t) =>
                    t.ticketNo.toLocaleLowerCase('tr-TR').includes(q) ||
                    t.model.toLocaleLowerCase('tr-TR').includes(q) ||
                    t.brandName.toLocaleLowerCase('tr-TR').includes(q)
            );
            return inName || inPhone || inTicket;
        });
    }, [parties, searchQuery, onlyWithDebt]);

    const selectedParty = useMemo(
        () => parties.find((p) => p.key === selectedPartyKey) || null,
        [parties, selectedPartyKey]
    );

    const selectedTicket: UnpaidTicketItem | null = useMemo(
        () => selectedParty?.tickets.find((t) => t.id === selectedTicketId) || null,
        [selectedParty, selectedTicketId]
    );

    const isUsdRepairerTicket =
        selectedParty?.type === 'REPAIRER' && selectedTicket?.currency === 'USD';

    const handleSelectParty = (party: UnpaidPartyItem) => {
        setSelectedPartyKey(party.key);
        setPayError('');
        setSuccessMsg('');
        if (party.tickets.length === 1) {
            const onlyTicket = party.tickets[0];
            setSelectedTicketId(onlyTicket.id);
            setPayAmount(String(onlyTicket.remaining));
        } else {
            setSelectedTicketId(null);
            setPayAmount('');
        }
    };

    const handleSelectTicket = (ticket: UnpaidTicketItem) => {
        setSelectedTicketId(ticket.id);
        setPayAmount(String(ticket.remaining));
        setPayError('');
        setSuccessMsg('');
    };

    const handlePayMethodChange = (nextMethod: 'CASH' | 'BANK_TRANSFER' | 'CREDIT_CARD') => {
        setPayMethod(nextMethod);
        setPayAccountId(pickDefaultAccountForMethod(nextMethod));
    };

    const matchingAccounts = useMemo(
        () => activeAccounts.filter((a) => a.type === payMethod),
        [activeAccounts, payMethod]
    );

    const accountOptionsToShow = matchingAccounts.length > 0 ? matchingAccounts : activeAccounts;

    const parsedAmount = parseFloat(payAmount.replace(',', '.'));
    const validAmount = Number.isFinite(parsedAmount) ? parsedAmount : 0;
    const remainingAfterPayment = selectedTicket
        ? Math.max(0, Math.round((selectedTicket.remaining - validAmount) * 100) / 100)
        : 0;

    const handleSubmitPayment = async () => {
        setPayError('');
        setSuccessMsg('');

        if (!selectedTicket) {
            setPayError('Lütfen ödeme alınacak işi (fişi) seçiniz.');
            return;
        }
        if (isUsdRepairerTicket) {
            setPayError('Bu fiş Dolar ($) cinsindedir. Önce fiş detayından güncel kur ile TL tutarına çeviriniz.');
            return;
        }
        if (!validAmount || validAmount <= 0) {
            setPayError('Lütfen 0\'dan büyük geçerli bir ödeme tutarı giriniz.');
            return;
        }

        const resolvedAccountId =
            payAccountId || (matchingAccounts.length === 1 ? matchingAccounts[0].id : '');

        if (accountOptionsToShow.length > 0 && !resolvedAccountId) {
            setPayError('Lütfen ödemenin aktarılacağı kasa / banka hesabını seçiniz.');
            return;
        }

        setIsSubmitting(true);
        try {
            await addPayment({
                ticketId: selectedTicket.id,
                method: payMethod,
                accountId: resolvedAccountId || undefined,
                amount: validAmount,
                notes: payNotes.trim() || undefined,
            });

            const ticketNoLabel = selectedTicket.ticketNo;
            const amountLabel = formatCurrency(validAmount);
            setPayNotes('');
            setSuccessMsg(`Fiş #${ticketNoLabel} için ${amountLabel} ödeme başarıyla kaydedildi.`);
            onPaymentSuccess();
            await fetchParties(selectedPartyKey);
        } catch (err: any) {
            setPayError(err?.message || 'Ödeme kaydedilirken bir hata oluştu.');
        } finally {
            setIsSubmitting(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div
                className="modal"
                style={{ maxWidth: '680px', width: '95%' }}
                onClick={(e) => e.stopPropagation()}
            >
                <div className="modal-header">
                    <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span>💳</span>
                        <span>Ödeme Al</span>
                    </h3>
                    <button className="modal-close" onClick={onClose} aria-label="Kapat">
                        ✕
                    </button>
                </div>

                <div className="modal-body" style={{ maxHeight: '76vh', overflowY: 'auto' }}>
                    {successMsg && (
                        <div
                            style={{
                                marginBottom: '14px',
                                padding: '10px 14px',
                                borderRadius: '8px',
                                background: 'rgba(16, 185, 129, 0.12)',
                                border: '1px solid rgba(16, 185, 129, 0.35)',
                                color: '#10b981',
                                fontSize: '13px',
                                fontWeight: 600,
                            }}
                        >
                            ✓ {successMsg}
                        </div>
                    )}

                    {loadError && (
                        <div
                            style={{
                                marginBottom: '14px',
                                padding: '10px 14px',
                                borderRadius: '8px',
                                background: 'rgba(239, 68, 68, 0.12)',
                                border: '1px solid rgba(239, 68, 68, 0.35)',
                                color: '#ef4444',
                                fontSize: '13px',
                            }}
                        >
                            {loadError}
                        </div>
                    )}

                    {/* ── STEP 1: CUSTOMER / REPAIRER PICKER ── */}
                    <div style={{ marginBottom: '18px' }}>
                        <div
                            style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                marginBottom: '8px',
                                gap: '8px',
                                flexWrap: 'wrap',
                            }}
                        >
                            <label
                                style={{
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    color: 'var(--text-secondary)',
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.04em',
                                }}
                            >
                                1. Müşteri / Tamirci Seçin
                            </label>

                            {!selectedParty && (
                                <div style={{ display: 'flex', gap: '6px' }}>
                                    <button
                                        type="button"
                                        className={`btn btn-sm ${onlyWithDebt ? 'btn-primary' : 'btn-secondary'}`}
                                        style={{ fontSize: '11px', padding: '3px 9px' }}
                                        onClick={() => setOnlyWithDebt(true)}
                                    >
                                        Borçlu Olanlar ({partiesWithDebtCount})
                                    </button>
                                    <button
                                        type="button"
                                        className={`btn btn-sm ${!onlyWithDebt ? 'btn-primary' : 'btn-secondary'}`}
                                        style={{ fontSize: '11px', padding: '3px 9px' }}
                                        onClick={() => setOnlyWithDebt(false)}
                                    >
                                        Tümü ({parties.length})
                                    </button>
                                </div>
                            )}
                        </div>

                        {selectedParty ? (
                            <div
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '12px',
                                    padding: '12px 14px',
                                    borderRadius: '10px',
                                    background: 'rgba(59, 130, 246, 0.08)',
                                    border: '1.5px solid var(--brand-primary)',
                                }}
                            >
                                <div style={{ minWidth: 0 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                        <span style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-primary)' }}>
                                            {selectedParty.name}
                                        </span>
                                        <span
                                            style={{
                                                fontSize: '10.5px',
                                                fontWeight: 700,
                                                padding: '2px 7px',
                                                borderRadius: '999px',
                                                background:
                                                    selectedParty.type === 'REPAIRER'
                                                        ? 'rgba(139, 92, 246, 0.16)'
                                                        : 'rgba(59, 130, 246, 0.16)',
                                                color: selectedParty.type === 'REPAIRER' ? '#a78bfa' : 'var(--brand-primary)',
                                            }}
                                        >
                                            {selectedParty.type === 'REPAIRER' ? 'Tamirci' : 'Şahıs'}
                                        </span>
                                    </div>
                                    <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', marginTop: '3px' }}>
                                        {selectedParty.phone || 'Telefon yok'} ·{' '}
                                        <strong style={{ color: selectedParty.unpaidCount > 0 ? '#ef4444' : '#10b981' }}>
                                            {selectedParty.unpaidCount} açık iş
                                            {selectedParty.totalRemaining > 0
                                                ? ` · Toplam Kalan: ${formatCurrency(selectedParty.totalRemaining)}`
                                                : ''}
                                        </strong>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => {
                                        setSelectedPartyKey(null);
                                        setSelectedTicketId(null);
                                        setPayAmount('');
                                        setPayError('');
                                    }}
                                >
                                    Değiştir
                                </button>
                            </div>
                        ) : (
                            <>
                                <input
                                    type="text"
                                    className="input"
                                    placeholder="🔍 Müşteri adı, tamirci adı, telefon veya fiş no ara..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    style={{ marginBottom: '10px', width: '100%' }}
                                    autoFocus
                                />

                                <div
                                    style={{
                                        border: '1px solid var(--border-primary)',
                                        borderRadius: '10px',
                                        maxHeight: '250px',
                                        overflowY: 'auto',
                                        background: 'var(--bg-secondary)',
                                    }}
                                >
                                    {isLoading ? (
                                        <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '13px' }}>
                                            Müşteriler ve açık işler yükleniyor...
                                        </div>
                                    ) : filteredParties.length === 0 ? (
                                        <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '13px' }}>
                                            {onlyWithDebt && !searchQuery
                                                ? 'Şu anda ödemesi alınmamış açık iş bulunmamaktadır.'
                                                : 'Aramanızla eşleşen müşteri veya tamirci bulunamadı.'}
                                        </div>
                                    ) : (
                                        filteredParties.map((party, idx) => (
                                            <button
                                                key={party.key}
                                                type="button"
                                                onClick={() => handleSelectParty(party)}
                                                style={{
                                                    width: '100%',
                                                    textAlign: 'left',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'space-between',
                                                    gap: '12px',
                                                    padding: '10px 14px',
                                                    background: 'transparent',
                                                    border: 'none',
                                                    borderBottom:
                                                        idx === filteredParties.length - 1
                                                            ? 'none'
                                                            : '1px solid var(--border-primary)',
                                                    cursor: 'pointer',
                                                    color: 'var(--text-primary)',
                                                    transition: 'background 0.12s',
                                                }}
                                                onMouseEnter={(e) => {
                                                    e.currentTarget.style.background = 'var(--bg-tertiary)';
                                                }}
                                                onMouseLeave={(e) => {
                                                    e.currentTarget.style.background = 'transparent';
                                                }}
                                            >
                                                <div style={{ minWidth: 0 }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
                                                        <span style={{ fontWeight: 600, fontSize: '13.5px' }}>
                                                            {party.name}
                                                        </span>
                                                        <span
                                                            style={{
                                                                fontSize: '10px',
                                                                fontWeight: 700,
                                                                padding: '1px 6px',
                                                                borderRadius: '999px',
                                                                background:
                                                                    party.type === 'REPAIRER'
                                                                        ? 'rgba(139, 92, 246, 0.15)'
                                                                        : 'rgba(100, 116, 139, 0.16)',
                                                                color:
                                                                    party.type === 'REPAIRER'
                                                                        ? '#a78bfa'
                                                                        : 'var(--text-secondary)',
                                                            }}
                                                        >
                                                            {party.type === 'REPAIRER' ? 'Tamirci' : 'Şahıs'}
                                                        </span>
                                                    </div>
                                                    <div style={{ fontSize: '11.5px', color: 'var(--text-tertiary)', marginTop: '2px' }}>
                                                        {party.phone || 'Telefon kayıtlı değil'}
                                                    </div>
                                                </div>

                                                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                                    {party.unpaidCount > 0 ? (
                                                        <>
                                                            <div
                                                                style={{
                                                                    fontWeight: 700,
                                                                    fontSize: '13.5px',
                                                                    color: '#ef4444',
                                                                }}
                                                            >
                                                                {party.totalRemaining > 0
                                                                    ? formatCurrency(party.totalRemaining)
                                                                    : party.hasUsdTickets
                                                                    ? 'USD Fiş'
                                                                    : '0 ₺'}
                                                            </div>
                                                            <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>
                                                                {party.unpaidCount} ödenmemiş iş
                                                            </div>
                                                        </>
                                                    ) : (
                                                        <span
                                                            style={{
                                                                fontSize: '11px',
                                                                color: 'var(--text-tertiary)',
                                                                padding: '2px 8px',
                                                                borderRadius: '999px',
                                                                background: 'var(--bg-tertiary)',
                                                            }}
                                                        >
                                                            Açık borç yok
                                                        </span>
                                                    )}
                                                </div>
                                            </button>
                                        ))
                                    )}
                                </div>
                            </>
                        )}
                    </div>

                    {/* ── STEP 2: UNPAID JOBS LIST FOR SELECTED CUSTOMER ── */}
                    {selectedParty && (
                        <div style={{ marginBottom: '18px' }}>
                            <label
                                style={{
                                    display: 'block',
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    color: 'var(--text-secondary)',
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.04em',
                                    marginBottom: '8px',
                                }}
                            >
                                2. Ödemesi Alınmamış İşler ({selectedParty.tickets.length})
                            </label>

                            {selectedParty.tickets.length === 0 ? (
                                <div
                                    style={{
                                        padding: '18px',
                                        borderRadius: '10px',
                                        background: 'var(--bg-secondary)',
                                        border: '1px dashed var(--border-primary)',
                                        textAlign: 'center',
                                        color: 'var(--text-tertiary)',
                                        fontSize: '13px',
                                    }}
                                >
                                    Bu müşteriye ait ödemesi alınmamış açık iş bulunmamaktadır.
                                </div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                    {selectedParty.tickets.map((t) => {
                                        const isSelected = selectedTicketId === t.id;
                                        const isUsd = selectedParty.type === 'REPAIRER' && t.currency === 'USD';
                                        const statusLabel =
                                            STATUS_LABELS[t.status as keyof typeof STATUS_LABELS] || t.status;
                                        const reqLabel =
                                            REQUEST_TYPE_LABELS[t.requestType as keyof typeof REQUEST_TYPE_LABELS] ||
                                            t.requestType;

                                        return (
                                            <div
                                                key={t.id}
                                                onClick={() => handleSelectTicket(t)}
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'space-between',
                                                    gap: '12px',
                                                    padding: '12px 14px',
                                                    borderRadius: '10px',
                                                    cursor: 'pointer',
                                                    border: isSelected
                                                        ? '1.5px solid var(--brand-primary)'
                                                        : '1px solid var(--border-primary)',
                                                    background: isSelected
                                                        ? 'rgba(59, 130, 246, 0.08)'
                                                        : 'var(--bg-secondary)',
                                                    transition: 'all 0.12s',
                                                }}
                                            >
                                                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', minWidth: 0 }}>
                                                    <input
                                                        type="radio"
                                                        name="unpaidTicketSelect"
                                                        checked={isSelected}
                                                        onChange={() => handleSelectTicket(t)}
                                                        style={{ marginTop: '4px', cursor: 'pointer' }}
                                                    />
                                                    <div style={{ minWidth: 0 }}>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                                            <span
                                                                style={{
                                                                    fontFamily: 'monospace',
                                                                    fontWeight: 700,
                                                                    fontSize: '13px',
                                                                    color: 'var(--brand-primary)',
                                                                }}
                                                            >
                                                                #{t.ticketNo}
                                                            </span>
                                                            <span
                                                                style={{
                                                                    fontSize: '11px',
                                                                    padding: '1px 7px',
                                                                    borderRadius: '999px',
                                                                    background: 'var(--bg-tertiary)',
                                                                    color: 'var(--text-secondary)',
                                                                    fontWeight: 600,
                                                                }}
                                                            >
                                                                {statusLabel}
                                                            </span>
                                                            <span style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>
                                                                {formatDate(t.createdAt)}
                                                            </span>
                                                            <Link
                                                                href={`/tickets/${t.id}`}
                                                                target="_blank"
                                                                onClick={(e) => e.stopPropagation()}
                                                                style={{
                                                                    fontSize: '11px',
                                                                    color: 'var(--text-tertiary)',
                                                                    textDecoration: 'underline',
                                                                }}
                                                            >
                                                                Fişe Git ↗
                                                            </Link>
                                                        </div>
                                                        <div
                                                            style={{
                                                                fontSize: '13.5px',
                                                                fontWeight: 600,
                                                                color: 'var(--text-primary)',
                                                                marginTop: '3px',
                                                            }}
                                                        >
                                                            {t.brandName} {t.model}
                                                            <span
                                                                style={{
                                                                    fontWeight: 400,
                                                                    color: 'var(--text-secondary)',
                                                                    marginLeft: '6px',
                                                                    fontSize: '12px',
                                                                }}
                                                            >
                                                                · {reqLabel}
                                                            </span>
                                                        </div>
                                                        {isUsd && (
                                                            <div
                                                                style={{
                                                                    fontSize: '11px',
                                                                    color: '#f59e0b',
                                                                    fontWeight: 600,
                                                                    marginTop: '3px',
                                                                }}
                                                            >
                                                                ⚠️ Dolar ($) fiş — ödeme için önce fişten TL&apos;ye çevirin
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>

                                                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                                    <div style={{ fontSize: '10.5px', color: 'var(--text-tertiary)' }}>
                                                        Kalan Borç
                                                    </div>
                                                    <div
                                                        style={{
                                                            fontSize: '15px',
                                                            fontWeight: 800,
                                                            color: '#ef4444',
                                                        }}
                                                    >
                                                        {isUsd
                                                            ? `$ ${t.remaining.toLocaleString('tr-TR')}`
                                                            : formatCurrency(t.remaining)}
                                                    </div>
                                                    <div style={{ fontSize: '10.5px', color: 'var(--text-tertiary)' }}>
                                                        Toplam: {isUsd ? `$ ${t.totalAmount || t.repairPrice}` : formatCurrency(t.totalAmount)}
                                                        {t.paidAmount > 0
                                                            ? ` · Ödenen: ${formatCurrency(t.paidAmount)}`
                                                            : ''}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    {/* ── STEP 3: PAYMENT FORM FOR SELECTED TICKET ── */}
                    {selectedTicket && (
                        <div
                            style={{
                                padding: '16px',
                                borderRadius: '10px',
                                background: 'var(--bg-secondary)',
                                border: '1px solid var(--border-primary)',
                            }}
                        >
                            <div
                                style={{
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    color: 'var(--text-secondary)',
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.04em',
                                    marginBottom: '12px',
                                }}
                            >
                                3. Ödeme Bilgileri — Fiş #{selectedTicket.ticketNo}
                            </div>

                            {isUsdRepairerTicket && (
                                <div
                                    style={{
                                        marginBottom: '12px',
                                        padding: '10px 12px',
                                        borderRadius: '8px',
                                        background: 'rgba(245, 158, 11, 0.12)',
                                        border: '1px solid rgba(245, 158, 11, 0.35)',
                                        color: '#f59e0b',
                                        fontSize: '12.5px',
                                    }}
                                >
                                    Bu fiş <strong>USD ($)</strong> para birimindedir. Ödeme alabilmek için{' '}
                                    <Link
                                        href={`/tickets/${selectedTicket.id}`}
                                        target="_blank"
                                        style={{ color: 'inherit', fontWeight: 700, textDecoration: 'underline' }}
                                    >
                                        fiş detay sayfasından
                                    </Link>{' '}
                                    güncel kur ile TL tutarına çevirmeniz gerekir.
                                </div>
                            )}

                            <div
                                style={{
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                                    gap: '12px',
                                    marginBottom: '12px',
                                }}
                            >
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label className="form-label required">Ödeme Yöntemi</label>
                                    <select
                                        className="input"
                                        disabled={isUsdRepairerTicket || isSubmitting}
                                        value={payMethod}
                                        onChange={(e) =>
                                            handlePayMethodChange(
                                                e.target.value as 'CASH' | 'BANK_TRANSFER' | 'CREDIT_CARD'
                                            )
                                        }
                                    >
                                        <option value="CASH">💵 Nakit</option>
                                        <option value="BANK_TRANSFER">🏦 Havale / EFT</option>
                                        <option value="CREDIT_CARD">💳 Kredi Kartı</option>
                                    </select>
                                </div>

                                <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label className="form-label required">Kasa / Banka Hesabı</label>
                                    <select
                                        className="input"
                                        disabled={isUsdRepairerTicket || isSubmitting}
                                        value={payAccountId}
                                        onChange={(e) => setPayAccountId(e.target.value)}
                                    >
                                        {accountOptionsToShow.length !== 1 && (
                                            <option value="">— Kasa / Hesap Seçin —</option>
                                        )}
                                        {accountOptionsToShow.map((acc) => (
                                            <option key={acc.id} value={acc.id}>
                                                {acc.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="form-group" style={{ marginBottom: '12px' }}>
                                <div
                                    style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        marginBottom: '4px',
                                    }}
                                >
                                    <label className="form-label required" style={{ marginBottom: 0 }}>
                                        Alınacak Tutar (₺)
                                    </label>
                                    {!isUsdRepairerTicket && (
                                        <button
                                            type="button"
                                            className="btn btn-ghost btn-sm"
                                            style={{ fontSize: '11px', padding: '2px 8px', color: 'var(--brand-primary)' }}
                                            onClick={() => setPayAmount(String(selectedTicket.remaining))}
                                        >
                                            Tamamını Doldur ({formatCurrency(selectedTicket.remaining)})
                                        </button>
                                    )}
                                </div>
                                <input
                                    type="text"
                                    inputMode="decimal"
                                    className="input"
                                    disabled={isUsdRepairerTicket || isSubmitting}
                                    value={payAmount}
                                    onChange={(e) => setPayAmount(e.target.value)}
                                    placeholder="0.00"
                                    style={{ fontSize: '16px', fontWeight: 700 }}
                                />
                                {!isUsdRepairerTicket && validAmount > 0 && (
                                    <div style={{ fontSize: '11.5px', color: 'var(--text-tertiary)', marginTop: '4px' }}>
                                        Ödeme sonrası kalan borç:{' '}
                                        <strong style={{ color: remainingAfterPayment === 0 ? '#10b981' : '#f59e0b' }}>
                                            {remainingAfterPayment === 0
                                                ? '0,00 ₺ (Tamamı ödenmiş olur)'
                                                : formatCurrency(remainingAfterPayment)}
                                        </strong>
                                    </div>
                                )}
                            </div>

                            <div className="form-group" style={{ marginBottom: 0 }}>
                                <label className="form-label">Not (Opsiyonel)</label>
                                <input
                                    type="text"
                                    className="input"
                                    disabled={isUsdRepairerTicket || isSubmitting}
                                    value={payNotes}
                                    onChange={(e) => setPayNotes(e.target.value)}
                                    placeholder="Örn: Nakit elden tahsil edildi, kısmi ödeme..."
                                />
                            </div>

                            {payError && (
                                <div
                                    style={{
                                        marginTop: '12px',
                                        padding: '8px 12px',
                                        borderRadius: '6px',
                                        background: 'rgba(239, 68, 68, 0.12)',
                                        color: '#ef4444',
                                        fontSize: '12.5px',
                                        fontWeight: 600,
                                    }}
                                >
                                    {payError}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                <div className="modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                    <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={onClose}
                        disabled={isSubmitting}
                    >
                        Kapat
                    </button>
                    {selectedTicket && !isUsdRepairerTicket && (
                        <button
                            type="button"
                            className="btn btn-primary"
                            onClick={handleSubmitPayment}
                            disabled={isSubmitting || validAmount <= 0}
                            style={{ minWidth: '150px', fontWeight: 700 }}
                        >
                            {isSubmitting ? '⏳ Kaydediliyor...' : '💳 Ödemeyi Kaydet'}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
