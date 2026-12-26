'use client';

import { useState, useRef, useEffect } from 'react';
import {
    WHATSAPP_MESSAGE_TEMPLATES,
    openWhatsAppTemplate,
    type WhatsAppTemplateKey,
} from '@/lib/whatsapp-receipt';

interface WhatsAppQuickMenuProps {
    ticket: any;
    /** Optional service record type ('PICKUP' | 'DELIVERY') to highlight the best template */
    recordType?: string;
    compact?: boolean;
    align?: 'left' | 'right';
}

export function WhatsAppQuickMenu({
    ticket,
    recordType,
    compact = false,
    align = 'right',
}: WhatsAppQuickMenuProps) {
    const [open, setOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        const onDocClick = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', onDocClick);
        return () => document.removeEventListener('mousedown', onDocClick);
    }, [open]);

    const phone = ticket?.customer?.phone || ticket?.repairer?.phone;
    if (!ticket || !phone) return null;

    // Pick context-aware recommended template
    const getRecommendedKey = (): WhatsAppTemplateKey => {
        if (recordType === 'PICKUP') return 'ON_THE_WAY_PICKUP';
        if (recordType === 'DELIVERY') return 'OUT_FOR_DELIVERY';
        const status = ticket?.status;
        if (status === 'TAMIR_TAMAMLANDI') return 'READY';
        if (status === 'TESLIMAT_SERVIS_ISTENDI') return 'OUT_FOR_DELIVERY';
        if (status === 'SERVIS_ISTENDI') return 'ON_THE_WAY_PICKUP';
        if (status === 'TESLIM_ALINDI') return 'RECEIVED';
        if (status === 'TESLIM_EDILDI' || status === 'TAMAMLANDI') return 'DELIVERED';
        return 'READY';
    };

    const recommendedKey = getRecommendedKey();
    const sortedTemplates = [
        ...WHATSAPP_MESSAGE_TEMPLATES.filter((t) => t.key === recommendedKey),
        ...WHATSAPP_MESSAGE_TEMPLATES.filter((t) => t.key !== recommendedKey),
    ];

    const handlePick = (key: WhatsAppTemplateKey) => {
        setOpen(false);
        openWhatsAppTemplate(ticket, key);
    };

    return (
        <div ref={containerRef} style={{ position: 'relative', display: 'inline-block' }}>
            <button
                type="button"
                className="btn btn-sm"
                onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setOpen((prev) => !prev);
                }}
                style={{
                    background: 'rgba(37, 211, 102, 0.14)',
                    color: '#16a34a',
                    border: '1px solid rgba(37, 211, 102, 0.45)',
                    fontWeight: 700,
                    fontSize: compact ? '12px' : '12.5px',
                    padding: compact ? '6px 12px' : undefined,
                    minHeight: compact ? '38px' : undefined,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    whiteSpace: 'nowrap',
                }}
                title="Hazır WhatsApp Bilgilendirme Mesajı Gönder"
            >
                💬 {compact ? 'WhatsApp' : 'WhatsApp Mesaj'} ▾
            </button>

            {open && (
                <div
                    onClick={(e) => e.stopPropagation()}
                    style={{
                        position: 'absolute',
                        top: 'calc(100% + 6px)',
                        [align === 'right' ? 'right' : 'left']: 0,
                        width: '270px',
                        maxWidth: '88vw',
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-primary)',
                        borderRadius: '10px',
                        boxShadow: '0 12px 32px rgba(0, 0, 0, 0.32)',
                        padding: '6px',
                        zIndex: 250,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '3px',
                    }}
                >
                    <div
                        style={{
                            padding: '5px 8px 6px',
                            borderBottom: '1px solid var(--border-primary)',
                            marginBottom: '2px',
                        }}
                    >
                        <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                            💬 Hazır WhatsApp Mesajları
                        </div>
                        <div style={{ fontSize: '10.5px', color: 'var(--text-tertiary)' }}>
                            Seçince sohbet hazır metinle açılır
                        </div>
                    </div>

                    {sortedTemplates.map((tpl) => {
                        const isRec = tpl.key === recommendedKey;
                        return (
                            <button
                                key={tpl.key}
                                type="button"
                                onClick={() => handlePick(tpl.key)}
                                style={{
                                    width: '100%',
                                    textAlign: 'left',
                                    padding: '8px 9px',
                                    borderRadius: '7px',
                                    border: isRec
                                        ? '1px solid rgba(37, 211, 102, 0.45)'
                                        : '1px solid transparent',
                                    background: isRec ? 'rgba(37, 211, 102, 0.1)' : 'transparent',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'flex-start',
                                    gap: '8px',
                                    transition: 'background 120ms ease',
                                }}
                                onMouseEnter={(e) => {
                                    if (!isRec) e.currentTarget.style.background = 'var(--bg-tertiary)';
                                }}
                                onMouseLeave={(e) => {
                                    if (!isRec) e.currentTarget.style.background = 'transparent';
                                }}
                            >
                                <span style={{ fontSize: '15px', lineHeight: 1.2, flexShrink: 0 }}>
                                    {tpl.icon}
                                </span>
                                <div style={{ minWidth: 0, flex: 1 }}>
                                    <div
                                        style={{
                                            fontSize: '12.5px',
                                            fontWeight: 700,
                                            color: 'var(--text-primary)',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '6px',
                                        }}
                                    >
                                        <span>{tpl.label}</span>
                                        {isRec && (
                                            <span
                                                style={{
                                                    fontSize: '9.5px',
                                                    fontWeight: 700,
                                                    padding: '1px 5px',
                                                    borderRadius: '4px',
                                                    background: '#25D366',
                                                    color: '#ffffff',
                                                }}
                                            >
                                                Önerilen
                                            </span>
                                        )}
                                    </div>
                                    <div
                                        style={{
                                            fontSize: '11px',
                                            color: 'var(--text-tertiary)',
                                            lineHeight: 1.3,
                                            marginTop: '1px',
                                        }}
                                    >
                                        {tpl.shortDesc}
                                    </div>
                                </div>
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
