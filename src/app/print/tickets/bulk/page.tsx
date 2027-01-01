import Link from 'next/link';
import { getTicketsByIds } from '@/actions/tickets';
import { getReceiptTemplate } from '@/actions/template';
import PrintToolbar from '@/components/print/PrintToolbar';
import TicketPrintDocument from '@/components/print/TicketPrintDocument';

export const dynamic = 'force-dynamic';

interface BulkPrintPageProps {
    searchParams: Promise<{ ids?: string; format?: string; autoPrint?: string }>;
}

export default async function BulkTicketPrintPage({ searchParams }: BulkPrintPageProps) {
    const resolved = await searchParams;
    const formatParam: 'a4' | 'roll' = resolved.format === 'roll' ? 'roll' : 'a4';
    const autoPrintParam = resolved.autoPrint === '1';
    const rawIds = (resolved.ids || '').split(',').map((s) => s.trim()).filter(Boolean);

    const [tickets, template] = await Promise.all([
        getTicketsByIds(rawIds),
        getReceiptTemplate(formatParam),
    ]);

    if (tickets.length === 0) {
        return (
            <div style={{ padding: '40px', textAlign: 'center', fontFamily: 'sans-serif' }}>
                <h2>Yazdırılacak fiş bulunamadı.</h2>
                <p style={{ color: '#6b7280', fontSize: '14px' }}>Lütfen Günlük Planlama sayfasından en az bir cihaz seçiniz.</p>
                <Link
                    href="/daily-planning"
                    style={{
                        display: 'inline-block',
                        padding: '8px 16px',
                        marginTop: '12px',
                        background: '#2563eb',
                        color: '#ffffff',
                        borderRadius: '6px',
                        textDecoration: 'none',
                        fontSize: '14px',
                        fontWeight: 600,
                    }}
                >
                    Günlük Planlamaya Dön
                </Link>
            </div>
        );
    }

    const isRoll = template?.format === 'roll' || formatParam === 'roll';
    const widthMm = template?.widthMm || (isRoll ? 80 : 210);
    const heightMm = template?.heightMm || (isRoll ? 100 : 297);

    const pageSizeCss = isRoll
        ? (template?.widthMm && template?.heightMm
            ? `${template.widthMm}mm ${template.heightMm}mm`
            : `${widthMm}mm auto`)
        : 'A4 portrait';

    const printableWidthNum = isRoll
        ? (template?.widthMm ? template.widthMm * 4 : (template?.width || 320))
        : 794;
    const printableHeightNum = isRoll
        ? (template?.heightMm ? template.heightMm * 4 : (template?.height || 600))
        : 1123;

    const rollPrintScale = isRoll && template?.widthMm ? (96 / 25.4) / 4 : 1;

    const otherFormat = isRoll ? 'a4' : 'roll';
    const idsQuery = encodeURIComponent(tickets.map((t) => t.id).join(','));
    const switchUrl = `/print/tickets/bulk?ids=${idsQuery}&format=${otherFormat}`;

    return (
        <div className="print-wrapper" style={{ minHeight: '100vh', background: '#f3f4f6', padding: '20px 0 40px', fontFamily: 'sans-serif' }}>
            <PrintToolbar
                title={`Toplu Yazdırma — ${tickets.length} Adet ${isRoll ? 'Rulo Etiket' : 'A4 Fiş'}`}
                printButtonLabel={`🖨️ ${tickets.length} ${isRoll ? 'Etiketi' : 'Fişi'} Yazdır`}
                switchUrl={switchUrl}
                switchLabel={isRoll ? '📄 A4 Fişlere Geç' : '🏷️ Rulo Etiketlere Geç'}
                subtitle={
                    isRoll
                        ? `🏷️ ${tickets.length} adet rulo etiket sırayla yazdırılmaya hazır (${widthMm}×${heightMm}mm). Yazdırma penceresinde etiket yazıcınızı seçip "Yazdır" butonuna basabilirsiniz.`
                        : `📄 ${tickets.length} adet A4 servis fişi sırayla yazdırılmaya hazır. Yazdırma penceresinde A4 yazıcınızı seçip "Yazdır" butonuna basabilirsiniz.`
                }
                autoPrint={autoPrintParam}
                autoPrintDelayMs={480}
            />

            <style dangerouslySetInnerHTML={{ __html: `
                @media print {
                    * {
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                        color-adjust: exact !important;
                    }
                    @page {
                        size: ${pageSizeCss};
                        margin: 0;
                    }
                    html, body {
                        width: 100% !important;
                        height: auto !important;
                        min-height: 0 !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        background: #ffffff !important;
                        overflow: visible !important;
                    }
                    .print-wrapper {
                        width: 100% !important;
                        min-height: 0 !important;
                        height: auto !important;
                        background: #ffffff !important;
                        padding: 0 !important;
                        margin: 0 !important;
                    }
                    .no-print {
                        display: none !important;
                        height: 0 !important;
                        width: 0 !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        border: none !important;
                    }
                    .bulk-print-item {
                        margin: 0 !important;
                        padding: 0 !important;
                        page-break-after: always !important;
                        break-after: page !important;
                        page-break-inside: avoid !important;
                        break-inside: avoid !important;
                    }
                    .bulk-print-item:last-child {
                        page-break-after: avoid !important;
                        break-after: avoid !important;
                    }
                    .bulk-print-slot {
                        ${isRoll
                            ? `width: ${widthMm}mm !important; height: ${template?.heightMm ? `${heightMm}mm` : 'auto'} !important; overflow: hidden !important; position: relative !important; margin: 0 !important; padding: 0 !important;`
                            : `width: 794px !important; height: 1123px !important; overflow: hidden !important; position: relative !important; margin: 0 auto !important; padding: 0 !important;`}
                    }
                    .printable-page {
                        width: ${printableWidthNum}px !important;
                        max-width: none !important;
                        height: ${isRoll ? (template?.heightMm ? `${printableHeightNum}px` : 'auto') : '1123px'} !important;
                        min-height: ${isRoll ? (template?.heightMm ? `${printableHeightNum}px` : 'auto') : '1123px'} !important;
                        margin: 0 !important;
                        padding: ${template && template.elements ? '0' : '20mm 15mm'} !important;
                        box-shadow: none !important;
                        box-sizing: border-box !important;
                        position: ${isRoll ? 'absolute' : 'relative'} !important;
                        top: 0 !important;
                        left: 0 !important;
                        background: #ffffff !important;
                        overflow: hidden !important;
                        ${isRoll && rollPrintScale !== 1 ? `transform: scale(${rollPrintScale.toFixed(6)}) !important; transform-origin: top left !important;` : ''}
                    }
                    img {
                        max-width: 100% !important;
                        object-fit: contain !important;
                    }
                }
            `}} />

            <div>
                {tickets.map((ticket, index) => {
                    const customerName = ticket.customer?.name || ticket.repairer?.name || 'Müşteri';
                    return (
                        <div
                            key={ticket.id}
                            className="bulk-print-item"
                            style={{ marginBottom: '24px' }}
                        >
                            {/* Screen-only page label */}
                            <div
                                className="no-print"
                                style={{
                                    width: `${printableWidthNum}px`,
                                    margin: '0 auto 6px auto',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    color: '#475569',
                                }}
                            >
                                <span>
                                    {index + 1} / {tickets.length} — Fiş #{ticket.ticketNo} · {customerName}
                                </span>
                                <span style={{ fontWeight: 500, color: '#64748b' }}>
                                    {ticket.brand?.name} {ticket.model}
                                </span>
                            </div>

                            <div className="bulk-print-slot" style={{ margin: '0 auto', width: `${printableWidthNum}px` }}>
                                <TicketPrintDocument
                                    ticket={ticket}
                                    template={template}
                                    isRoll={isRoll}
                                    printableWidthNum={printableWidthNum}
                                    printableHeightNum={printableHeightNum}
                                />
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
