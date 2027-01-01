'use client';

import { useEffect } from 'react';
import Link from 'next/link';

interface PrintToolbarProps {
    ticketNo?: string;
    title?: string;
    subtitle?: string;
    printButtonLabel?: string;
    switchUrl?: string;
    switchLabel?: string;
    autoPrint?: boolean;
    autoPrintDelayMs?: number;
}

export default function PrintToolbar({
    ticketNo,
    title,
    subtitle,
    printButtonLabel = '🖨️ Yazdır / PDF Kaydet',
    switchUrl,
    switchLabel,
    autoPrint,
    autoPrintDelayMs = 350,
}: PrintToolbarProps) {
    useEffect(() => {
        if (!autoPrint) return;
        let cancelled = false;
        let timer: ReturnType<typeof setTimeout> | null = null;

        const schedulePrint = () => {
            if (cancelled) return;
            timer = setTimeout(() => {
                if (!cancelled) window.print();
            }, autoPrintDelayMs);
        };

        if (typeof document !== 'undefined' && document.fonts?.ready) {
            document.fonts.ready.then(schedulePrint).catch(schedulePrint);
        } else {
            schedulePrint();
        }

        return () => {
            cancelled = true;
            if (timer) clearTimeout(timer);
        };
    }, [autoPrint, autoPrintDelayMs]);

    const heading = title || `Yazdırma Ekranı — Fiş No: ${ticketNo || ''}`;

    return (
        <>
            {/* Top Toolbar (no-print) */}
            <div className="no-print" style={{
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                height: '60px',
                background: '#ffffff',
                borderBottom: '1px solid #e5e7eb',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0 24px',
                boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                zIndex: 1000,
                gap: '12px',
            }}>
                <div style={{ fontSize: '15px', fontWeight: 600, color: '#1f2937', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {heading}
                </div>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexShrink: 0 }}>
                    {switchUrl && switchLabel && (
                        <Link
                            href={switchUrl}
                            style={{
                                background: '#f8fafc',
                                color: '#0f172a',
                                border: '1px solid #cbd5e1',
                                padding: '8px 14px',
                                borderRadius: '6px',
                                fontWeight: 600,
                                fontSize: '13.5px',
                                textDecoration: 'none',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                            }}
                        >
                            {switchLabel}
                        </Link>
                    )}
                    <button
                        type="button"
                        onClick={() => window.print()}
                        style={{
                            background: '#2563eb',
                            color: '#ffffff',
                            border: 'none',
                            padding: '8px 16px',
                            borderRadius: '6px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            fontSize: '14px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                        }}
                    >
                        {printButtonLabel}
                    </button>
                    <button
                        type="button"
                        onClick={() => window.close()}
                        style={{
                            background: '#ffffff',
                            color: '#4b5563',
                            border: '1px solid #d1d5db',
                            padding: '8px 16px',
                            borderRadius: '6px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            fontSize: '14px',
                        }}
                    >
                        ✕ Kapat
                    </button>
                </div>
            </div>

            {/* Print Tips Info Alert (no-print) */}
            <div className="no-print" style={{
                maxWidth: '800px',
                margin: '70px auto 14px auto',
                background: '#eff6ff',
                border: '1px solid #bfdbfe',
                padding: '12px 16px',
                borderRadius: '8px',
                color: '#1e40af',
                fontSize: '13px',
                lineHeight: '1.5',
            }}>
                {subtitle || (
                    <>
                        💡 <b>İpucu:</b> Telefonunuza veya bilgisayarınıza PDF olarak kaydetmek için <b>&quot;Yazdır / PDF Kaydet&quot;</b> butonuna tıklayın, açılan pencerede hedef yazıcıyı <b>&quot;PDF Olarak Kaydet&quot;</b> olarak seçin. İndirdiğiniz PDF&apos;i kolayca WhatsApp üzerinden müşterilerinize gönderebilirsiniz.
                    </>
                )}
            </div>
        </>
    );
}
