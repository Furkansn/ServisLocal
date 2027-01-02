import { getTicketById } from '@/actions/tickets';
import { getReceiptTemplate } from '@/actions/template';
import { formatCurrency, formatDate, REQUEST_TYPE_LABELS, CUSTOMER_TYPE_LABELS } from '@/lib/constants';
import { STATUS_LABELS } from '@/lib/state-machine';
import PrintToolbar from '@/components/print/PrintToolbar';
import AutoFitLabelText from '@/components/print/AutoFitLabelText';
import TvDiagramImage from '@/components/print/TvDiagramImage';
import { getMarkedTvPartsForTicket, isTvDiagramElement } from '@/lib/tv-diagram-markers';
import Link from 'next/link';

const ZeroLogo = ({ size = 70 }: { size?: number }) => (
    <img src="/logo.png" alt="Zero Elektronik Logo" width={size} height={size} style={{ objectFit: 'contain' }} />
);

interface TicketPrintPageProps {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ format?: string; autoPrint?: string }>;
}

export default async function TicketPrintPage({ params, searchParams }: TicketPrintPageProps) {
    const { id: ticketId } = await params;
    const resolvedSearchParams = await searchParams;
    const formatParam = (resolvedSearchParams.format as 'a4' | 'roll') || 'a4';
    const autoPrintParam = resolvedSearchParams.autoPrint === '1';

    let ticket: any = null;
    let template: any = null;

    try {
        [ticket, template] = await Promise.all([
            getTicketById(ticketId),
            getReceiptTemplate(formatParam),
        ]);
    } catch (err) {
        console.error('Veriler yüklenirken hata oluştu:', err);
    }

    if (!ticket) {
        return (
            <div style={{ padding: '40px', textAlign: 'center', fontFamily: 'sans-serif' }}>
                <h2>Hata: Fiş bulunamadı.</h2>
                <Link
                    href="/"
                    style={{
                        display: 'inline-block',
                        padding: '8px 16px',
                        marginTop: '16px',
                        background: '#2563eb',
                        color: '#ffffff',
                        borderRadius: '6px',
                        textDecoration: 'none',
                        fontSize: '14px',
                        fontWeight: 600,
                    }}
                >
                    Ana Sayfaya Dön
                </Link>
            </div>
        );
    }

    // Dynamic Variables Replacement Parser
    const renderVariableText = (content?: string) => {
        if (!content) return '';
        let result = content;

        const customerName = ticket.customer?.name || ticket.repairer?.name || '-';
        const customerPhone = ticket.customer?.phone || ticket.repairer?.phone || '-';
        const customerAddress = ticket.customer?.address || ticket.repairer?.address || '';
        const customerCity = ticket.customer?.city || ticket.repairer?.city || '';
        const customerDistrict = ticket.customer?.district || ticket.repairer?.district || '';
        const fullAddress = [customerAddress, customerDistrict, customerCity].filter(Boolean).join(' ');

        const pickupRecord = ticket.serviceRecords?.find((sr: any) => sr.type === 'PICKUP');
        const pickupDate = pickupRecord ? formatDate(pickupRecord.scheduledDate) : formatDate(ticket.createdAt);

        const formatAmount = (num: number) => {
            if (ticket.currency === 'USD') return `$ ${num.toLocaleString('tr-TR')}`;
            return formatCurrency(num);
        };

        const replacements: Record<string, string> = {
            ticketNo: ticket.ticketNo || '',
            customerName: customerName,
            customerPhone: customerPhone,
            customerAddress: fullAddress,
            customerType: CUSTOMER_TYPE_LABELS[ticket.customerType as keyof typeof CUSTOMER_TYPE_LABELS] || ticket.customerType || '',
            requestType: REQUEST_TYPE_LABELS[ticket.requestType as keyof typeof REQUEST_TYPE_LABELS] || ticket.requestType || '',
            creationDate: formatDate(ticket.createdAt),
            entryDate: formatDate(ticket.createdAt),
            pickupDate: pickupDate,
            deviceCondition: ticket.deviceCondition || '',
            brand: ticket.brand?.name || '',
            model: ticket.model || '',
            totalAmount: formatAmount(Number(ticket.totalAmount || 0)),
            status: STATUS_LABELS[ticket.status as keyof typeof STATUS_LABELS] || ticket.status || '',
            warranty: ticket.hasWarranty ? 'Servis Garantili' : '',
        };

        Object.entries(replacements).forEach(([key, val]) => {
            result = result.replaceAll(`{{${key}}}`, val);
        });

        return result;
    };

    const renderVariableTextHtml = (content?: string) => {
        if (!content) return '';
        let result = renderVariableText(content);
        result = result.replace(/\*\*(.*?)\*\*/g, '<b>$1</b>');
        result = result.replace(/\*(.*?)\*/g, '<i>$1</i>');
        return result;
    };

    const modelPrefix = ticket.model?.trim() ? `${ticket.model.trim()} - ` : '';
    const formatServiceItemName = (label: string) => {
        const clean = label.trim();
        if (!modelPrefix) return clean;
        if (clean.toLocaleUpperCase('tr-TR').startsWith(modelPrefix.toLocaleUpperCase('tr-TR'))) {
            return clean;
        }
        return `${modelPrefix}${clean}`;
    };

    // Table parsing & rendering
    const renderTable = (el: any) => {
        let tableItems: { name: string; price: number; quantity: number }[] = [];
        const rawItems = ticket.repairItems;
        let parsedItems: any[] = [];
        if (rawItems) {
            if (typeof rawItems === 'string') {
                try {
                    parsedItems = JSON.parse(rawItems);
                } catch (e) {
                    parsedItems = [];
                }
            } else if (Array.isArray(rawItems)) {
                parsedItems = rawItems;
            }
        }
        if (parsedItems.length > 0) {
            parsedItems.forEach((item) => {
                const baseName = item.customType || REQUEST_TYPE_LABELS[item.type as keyof typeof REQUEST_TYPE_LABELS] || item.type || 'Tamir Ücreti';
                tableItems.push({
                    name: formatServiceItemName(baseName),
                    price: Number(item.price),
                    quantity: 1,
                });
            });
        } else {
            const baseName = REQUEST_TYPE_LABELS[ticket.requestType as keyof typeof REQUEST_TYPE_LABELS] || 'Tamir Ücreti';
            tableItems.push({
                name: formatServiceItemName(baseName),
                price: Number(ticket.repairPrice || 0),
                quantity: 1,
            });
        }

        if (ticket.accessories && ticket.accessories.length > 0) {
            ticket.accessories.forEach((acc: any) => {
                tableItems.push({
                    name: acc.product?.name || 'Aksesuar',
                    price: Number(acc.unitPrice),
                    quantity: acc.quantity,
                });
            });
        }

        return (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: `${el.styles?.fontSize || 12}px` }}>
                <thead>
                    <tr style={{ background: el.styles?.headerBackgroundColor || '#2461db' }}>
                        {el.columns?.map((col: any) => (
                            <th
                                key={col.id}
                                style={{
                                    border: `${el.styles?.borderWidth || 1}px solid ${el.styles?.borderColor || '#cccccc'}`,
                                    padding: '6px 8px',
                                    textAlign: col.key === 'price' || col.key === 'total' ? 'right' : col.key === 'qty' ? 'center' : 'left',
                                    fontWeight: 'bold',
                                    width: `${col.width}%`,
                                    background: el.styles?.headerBackgroundColor || '#2461db',
                                    color: el.styles?.headerColor || '#ffffff',
                                }}
                            >
                                {col.title}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {tableItems.map((item, idx) => (
                        <tr key={idx} style={{ background: el.styles?.backgroundColor || '#ffffff' }}>
                            {el.columns?.map((col: any) => {
                                let val = '';
                                if (col.key === 'name') val = item.name;
                                if (col.key === 'price') val = ticket.currency === 'USD' ? `$ ${item.price.toLocaleString('tr-TR')}` : formatCurrency(item.price);
                                if (col.key === 'qty') val = String(item.quantity);
                                if (col.key === 'total') val = ticket.currency === 'USD' ? `$ ${(item.price * item.quantity).toLocaleString('tr-TR')}` : formatCurrency(item.price * item.quantity);

                                return (
                                    <td
                                        key={col.id}
                                        style={{
                                            border: `${el.styles?.borderWidth || 1}px solid ${el.styles?.borderColor || '#cccccc'}`,
                                            padding: '6px 8px',
                                            textAlign: col.key === 'price' || col.key === 'total' ? 'right' : col.key === 'qty' ? 'center' : 'left',
                                            color: el.styles?.color || '#000000',
                                            background: el.styles?.backgroundColor || '#ffffff',
                                        }}
                                    >
                                        {val}
                                    </td>
                                );
                            })}
                        </tr>
                    ))}
                </tbody>
            </table>
        );
    };

    const markedTvParts = getMarkedTvPartsForTicket(ticket);

    // Default Fallback calculations
    const customerName = ticket.customer?.name || ticket.repairer?.name || '-';
    const customerPhone = ticket.customer?.phone || ticket.repairer?.phone || '-';
    const customerAddress = ticket.customer?.address || ticket.repairer?.address || '';
    const customerCity = ticket.customer?.city || ticket.repairer?.city || '';
    const customerDistrict = ticket.customer?.district || ticket.repairer?.district || '';
    const fullAddress = [customerAddress, customerDistrict, customerCity].filter(Boolean).join(' ');
    const creationDate = formatDate(ticket.createdAt);
    const pickupRecord = ticket.serviceRecords?.find((sr: any) => sr.type === 'PICKUP');
    const pickupDate = pickupRecord ? formatDate(pickupRecord.scheduledDate) : formatDate(ticket.createdAt);

    let fallbackItems: { name: string; price: number; quantity: number }[] = [];
    const rawItems = ticket.repairItems;
    let parsedItems: any[] = [];
    if (rawItems) {
        if (typeof rawItems === 'string') {
            try {
                parsedItems = JSON.parse(rawItems);
            } catch (e) {
                parsedItems = [];
            }
        } else if (Array.isArray(rawItems)) {
            parsedItems = rawItems;
        }
    }
    if (parsedItems.length > 0) {
        parsedItems.forEach((item) => {
            const baseName = item.customType || REQUEST_TYPE_LABELS[item.type as keyof typeof REQUEST_TYPE_LABELS] || item.type || 'Tamir Ücreti';
            fallbackItems.push({
                name: formatServiceItemName(baseName),
                price: Number(item.price),
                quantity: 1,
            });
        });
    } else {
        const baseName = REQUEST_TYPE_LABELS[ticket.requestType as keyof typeof REQUEST_TYPE_LABELS] || 'Tamir Ücreti';
        fallbackItems.push({
            name: formatServiceItemName(baseName),
            price: Number(ticket.repairPrice || 0),
            quantity: 1,
        });
    }
    if (ticket.accessories && ticket.accessories.length > 0) {
        ticket.accessories.forEach((acc: any) => {
            fallbackItems.push({
                name: acc.product?.name || 'Aksesuar',
                price: Number(acc.unitPrice),
                quantity: acc.quantity,
            });
        });
    }
    const subtotal = fallbackItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const grandTotal = Number(ticket.totalAmount || 0);

    const isRoll = template?.format === 'roll' || formatParam === 'roll';
    const pageSizeCss = isRoll
        ? (template?.widthMm && template?.heightMm
            ? `${template.widthMm}mm ${template.heightMm}mm`
            : (template?.widthMm ? `${template.widthMm}mm auto` : '80mm auto'))
        : 'A4 portrait';

    const printableWidthNum = isRoll
        ? (template?.widthMm ? template.widthMm * 4 : (template?.width || 320))
        : 794;

    const printableHeightNum = isRoll
        ? (template?.heightMm ? template.heightMm * 4 : (template?.height || 600))
        : 1123;

    const printableWidth = `${printableWidthNum}px`;

    const printableHeight = isRoll
        ? (template?.heightMm ? `${printableHeightNum}px` : 'auto')
        : '1123px';

    // Template builder uses 4px per mm; CSS print uses 96/25.4 ≈ 3.7795275px per mm.
    // Scaling by 3.7795275 / 4 ensures the full designed label fits 1:1 on physical thermal paper without right/bottom clipping.
    const rollPrintScale = isRoll && template?.widthMm ? (96 / 25.4) / 4 : 1;

    return (
        <div className="print-wrapper" style={{ minHeight: '100vh', background: '#f3f4f6', padding: '20px 0', fontFamily: 'sans-serif' }}>
            <PrintToolbar ticketNo={ticket.ticketNo} autoPrint={autoPrintParam} />

            {/* CSS Print Styles */}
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
                        min-height: auto !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        background: #ffffff !important;
                        overflow: visible !important;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                    .print-wrapper {
                        width: 100% !important;
                        min-height: 0 !important;
                        height: auto !important;
                        background: #ffffff !important;
                        padding: 0 !important;
                        margin: 0 !important;
                        overflow: visible !important;
                    }
                    .no-print {
                        display: none !important;
                        height: 0 !important;
                        width: 0 !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        border: none !important;
                    }
                    .printable-page {
                        width: ${printableWidth} !important;
                        max-width: ${isRoll ? 'none' : '100%'} !important;
                        height: ${printableHeight} !important;
                        min-height: ${printableHeight} !important;
                        margin: ${isRoll ? '0' : '0 auto'} !important;
                        padding: ${template && template.elements ? '0' : '20mm 15mm'} !important;
                        box-shadow: none !important;
                        box-sizing: border-box !important;
                        position: relative !important;
                        background: #ffffff !important;
                        overflow: ${isRoll ? 'hidden' : 'visible'} !important;
                        ${isRoll && rollPrintScale !== 1 ? `transform: scale(${rollPrintScale.toFixed(6)}) !important; transform-origin: top left !important;` : ''}
                        page-break-after: avoid !important;
                        break-after: avoid !important;
                        page-break-before: avoid !important;
                        break-before: avoid !important;
                        page-break-inside: avoid !important;
                        break-inside: avoid !important;
                    }
                    th, td, tr, table {
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                    img {
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                        max-width: 100% !important;
                        object-fit: contain !important;
                    }
                }
            `}} />

            {/* Render block */}
            {template && template.elements ? (
                /* ─── CUSTOM DESIGNED RECEIPT TEMPLATE ─── */
                <div className="printable-page" style={{
                    width: printableWidth,
                    height: printableHeight,
                    minHeight: printableHeight,
                    background: '#ffffff',
                    margin: '0 auto',
                    padding: '0px',
                    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
                    boxSizing: 'border-box',
                    position: 'relative',
                    overflow: isRoll ? 'hidden' : 'visible',
                }}>
                    {template.elements.map((el: any) => {
                        const clampedW = isRoll
                            ? Math.max(20, Math.min(Number(el.width) || 20, printableWidthNum - Math.max(0, Number(el.x) || 0)))
                            : el.width;
                        const clampedH = isRoll && template?.heightMm
                            ? Math.max(12, Math.min(Number(el.height) || 12, printableHeightNum - Math.max(0, Number(el.y) || 0)))
                            : el.height;

                        const elementStyles: React.CSSProperties = {
                            position: 'absolute',
                            left: `${el.x}px`,
                            top: `${el.y}px`,
                            width: `${clampedW}px`,
                            height: `${clampedH}px`,
                            fontFamily: el.styles?.fontFamily || 'sans-serif',
                            fontSize: `${el.styles?.fontSize || 14}px`,
                            fontWeight: el.styles?.fontWeight || 'normal',
                            lineHeight: el.styles?.lineHeight || 1.4,
                            textAlign: el.styles?.textAlign || 'left',
                            color: el.styles?.color || '#000000',
                            backgroundColor: el.styles?.backgroundColor || 'transparent',
                            padding: (!isRoll && (el.type === 'text' || el.type === 'variable')) ? '4px' : '0px',
                            boxSizing: 'border-box',
                            overflow: isRoll ? 'hidden' : 'visible',
                            WebkitPrintColorAdjust: 'exact',
                            printColorAdjust: 'exact',
                        };

                        return (
                            <div key={el.id} style={elementStyles}>
                                {el.type === 'text' && (
                                    isRoll ? (
                                        <AutoFitLabelText
                                            html={renderVariableTextHtml(el.content)}
                                            rawContent={el.content}
                                            boxWidth={clampedW}
                                            boxHeight={clampedH}
                                            baseFontSize={el.styles?.fontSize || 14}
                                            fontFamily={el.styles?.fontFamily || 'sans-serif'}
                                            fontWeight={el.styles?.fontWeight || 'normal'}
                                            lineHeight={el.styles?.lineHeight || 1.4}
                                            textAlign={el.styles?.textAlign || 'left'}
                                            color={el.styles?.color || '#000000'}
                                            backgroundColor={el.styles?.backgroundColor || 'transparent'}
                                        />
                                    ) : (
                                        <div
                                            style={{ whiteSpace: 'pre-wrap' }}
                                            dangerouslySetInnerHTML={{ __html: renderVariableTextHtml(el.content) }}
                                        />
                                    )
                                )}
                                {el.type === 'variable' && (
                                    isRoll ? (
                                        <AutoFitLabelText
                                            html={renderVariableTextHtml(el.content)}
                                            rawContent={el.content}
                                            boxWidth={clampedW}
                                            boxHeight={clampedH}
                                            baseFontSize={el.styles?.fontSize || 14}
                                            fontFamily={el.styles?.fontFamily || 'sans-serif'}
                                            fontWeight={el.styles?.fontWeight || 700}
                                            lineHeight={el.styles?.lineHeight || 1.4}
                                            textAlign={el.styles?.textAlign || 'left'}
                                            color={el.styles?.color || '#000000'}
                                            backgroundColor={el.styles?.backgroundColor || 'transparent'}
                                            isVariable
                                        />
                                    ) : (
                                        <div
                                            style={{ fontWeight: 700, whiteSpace: 'pre-wrap' }}
                                            dangerouslySetInnerHTML={{ __html: renderVariableTextHtml(el.content) }}
                                        />
                                    )
                                )}
                                {el.type === 'image' && el.content && (
                                    isTvDiagramElement(el, isRoll) ? (
                                        <TvDiagramImage
                                            src={el.content}
                                            markedParts={markedTvParts}
                                        />
                                    ) : (
                                        <img
                                            src={el.content}
                                            alt="Logo"
                                            style={{
                                                width: '100%',
                                                height: '100%',
                                                objectFit: 'contain',
                                                display: 'block',
                                                WebkitPrintColorAdjust: 'exact',
                                                printColorAdjust: 'exact',
                                            }}
                                        />
                                    )
                                )}
                                {el.type === 'divider' && (
                                    <div style={{
                                        width: '100%',
                                        height: '100%',
                                        display: 'flex',
                                        alignItems: 'center',
                                    }}>
                                        <div style={{
                                            width: '100%',
                                            borderTop: `${el.styles?.borderWidth || 2}px ${el.styles?.borderStyle || 'solid'} ${el.styles?.borderColor || '#000000'}`,
                                            WebkitPrintColorAdjust: 'exact',
                                            printColorAdjust: 'exact',
                                        }} />
                                    </div>
                                )}
                                {el.type === 'shape' && (
                                    <div style={{ width: '100%', height: '100%', position: 'relative', overflow: 'hidden' }}>
                                        {el.styles?.shapeType === 'triangle' ? (
                                            <svg
                                                width="100%"
                                                height="100%"
                                                viewBox="0 0 100 100"
                                                preserveAspectRatio="none"
                                                style={{ display: 'block' }}
                                            >
                                                <polygon
                                                    points="50,5 95,95 5,95"
                                                    fill={el.styles?.isTransparentFill ? 'transparent' : (el.styles?.backgroundColor || '#e5e7eb')}
                                                    stroke={el.styles?.isTransparentBorder ? 'transparent' : (el.styles?.borderColor || '#000000')}
                                                    strokeWidth={el.styles?.isTransparentBorder ? 0 : (el.styles?.borderWidth || 2)}
                                                    strokeDasharray={
                                                        el.styles?.borderStyle === 'dashed'
                                                            ? '6,4'
                                                            : el.styles?.borderStyle === 'dotted'
                                                            ? '2,2'
                                                            : undefined
                                                    }
                                                    strokeLinejoin="round"
                                                    strokeLinecap="round"
                                                />
                                            </svg>
                                        ) : (
                                            <div style={{
                                                width: '100%',
                                                height: '100%',
                                                boxSizing: 'border-box',
                                                borderRadius: el.styles?.shapeType === 'circle' ? '50%' : `${el.styles?.borderRadius ?? 8}px`,
                                                backgroundColor: el.styles?.isTransparentFill ? 'transparent' : (el.styles?.backgroundColor || '#e5e7eb'),
                                                border: el.styles?.isTransparentBorder
                                                    ? 'none'
                                                    : `${el.styles?.borderWidth || 2}px ${el.styles?.borderStyle || 'solid'} ${el.styles?.borderColor || '#000000'}`,
                                                WebkitPrintColorAdjust: 'exact',
                                                printColorAdjust: 'exact',
                                            }} />
                                        )}
                                    </div>
                                )}
                                {el.type === 'table' && renderTable(el)}
                            </div>
                        );
                    })}
                </div>
            ) : (
                /* ─── DEFAULT FALLBACK ZERO ELEKTRONIK A4 RECEIPT ─── */
                <div className="printable-page" style={{
                    width: '794px',
                    height: '1123px',
                    background: '#ffffff',
                    margin: '0 auto',
                    padding: '20mm 15mm',
                    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
                    boxSizing: 'border-box',
                    position: 'relative',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between'
                }}>
                    {/* Top Section: Header & Metadata */}
                    <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '24px' }}>
                            {/* Left Side: Logo & Address */}
                            <div style={{ display: 'flex', gap: '16px' }}>
                                <ZeroLogo size={70} />
                                <div style={{ fontFamily: 'sans-serif' }}>
                                    <div style={{ fontSize: '16px', fontWeight: 800, color: '#1f2937', marginBottom: '4px' }}>
                                        Zero Elektronik Tv Ekran Değişim ve
                                    </div>
                                    <div style={{ fontSize: '16px', fontWeight: 800, color: '#1f2937', marginBottom: '8px' }}>
                                        Tamir Servisi
                                    </div>
                                    <div style={{ fontSize: '11px', color: '#4b5563', lineHeight: '1.4' }}>
                                        Turgut Reis mah. Armutlu Sok.<br />
                                        Sultanbeyli - İstanbul<br />
                                        zero@ledtvpaneli.com<br />
                                        Telefon: 05347634654
                                    </div>
                                </div>
                            </div>

                            {/* Right Side: Status Badge & System Info */}
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', textAlign: 'right' }}>
                                <div style={{
                                    background: '#00B0FF',
                                    color: '#ffffff',
                                    fontSize: '13px',
                                    fontWeight: 800,
                                    padding: '6px 20px',
                                    borderRadius: '4px',
                                    textTransform: 'uppercase',
                                    marginBottom: '20px',
                                    letterSpacing: '0.5px'
                                }}>
                                    {STATUS_LABELS[ticket.status as keyof typeof STATUS_LABELS] || 'Kabul Edildi'}
                                </div>
                                <div style={{ fontSize: '12px', color: '#374151', lineHeight: '1.6' }}>
                                    <div><b>Fiş No :</b> <span style={{ fontFamily: 'monospace', fontSize: '13px', fontWeight: 600 }}>{ticket.ticketNo}</span></div>
                                    <div><b>Fiş Oluşturulma Tarihi :</b> {creationDate}</div>
                                    <div><b>Cihaz Teslim Alma Tarihi :</b> {pickupDate}</div>
                                </div>
                            </div>
                        </div>

                        <div style={{ borderBottom: '1px solid #e5e7eb', marginBottom: '20px' }}></div>

                        {/* Middle Section: Form Title & Customer info */}
                        <div style={{ marginBottom: '25px' }}>
                            <h2 style={{ fontSize: '15px', fontWeight: 800, color: '#111827', margin: '0 0 12px 0', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span>{ticket.brand?.name} Tv {REQUEST_TYPE_LABELS[ticket.requestType as keyof typeof REQUEST_TYPE_LABELS] || 'Cihaz'} Tamir Teslim Formu</span>
                                {ticket.hasWarranty && (
                                    <span style={{ fontSize: '11px', fontWeight: 800, padding: '2px 8px', borderRadius: '4px', background: '#dcfce7', color: '#15803d', border: '1px solid #86efac' }}>
                                        🛡️ SERVİS GARANTİLİ
                                    </span>
                                )}
                            </h2>
                            <div style={{ fontSize: '13px', color: '#111827', fontWeight: 700, lineHeight: '1.6' }}>
                                <div>{customerName}</div>
                                <div style={{ fontWeight: 500 }}>{customerPhone}</div>
                                <div style={{ fontWeight: 400, color: '#4b5563', marginTop: '2px', maxWidth: '500px' }}>
                                    {fullAddress}
                                </div>
                            </div>

                            {/* Cihaz Hasar Durumu (Varsa) */}
                            {ticket.deviceCondition && (
                                <div style={{
                                    marginTop: '12px',
                                    padding: '8px 12px',
                                    background: '#fef3c7',
                                    border: '1px solid #fde68a',
                                    borderRadius: '6px',
                                    fontSize: '12px',
                                    color: '#92400e',
                                    lineHeight: '1.4'
                                }}>
                                    <span style={{ fontWeight: 800 }}>🔍 Cihaz Hasar / Teslim Durumu: </span>
                                    <span>{ticket.deviceCondition}</span>
                                </div>
                            )}
                        </div>

                        {/* Services and Accessories Table */}
                        <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '30px', fontSize: '13px' }}>
                            <thead>
                                <tr style={{ background: '#EFF6FF', borderBottom: '1px solid #bfdbfe' }}>
                                    <th style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 700, color: '#1e40af', width: '50%' }}>Ürün Veya Hizmet</th>
                                    <th style={{ textAlign: 'right', padding: '10px 12px', fontWeight: 700, color: '#1e40af', width: '16%' }}>Fiyat</th>
                                    <th style={{ textAlign: 'center', padding: '10px 12px', fontWeight: 700, color: '#1e40af', width: '14%' }}>Adet</th>
                                    <th style={{ textAlign: 'right', padding: '10px 12px', fontWeight: 700, color: '#1e40af', width: '20%' }}>Satır Toplamı</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr style={{ borderBottom: '1px solid #f3f4f6' }}>
                                    <td colSpan={4} style={{ padding: '12px 12px 6px 12px', fontWeight: 800, color: '#111827', fontSize: '14px' }}>
                                        {ticket.model}
                                    </td>
                                </tr>

                                {fallbackItems.map((item, idx) => (
                                    <tr key={idx} style={{ borderBottom: '1px solid #f3f4f6' }}>
                                        <td style={{ padding: '8px 12px', color: '#374151' }}>{item.name}</td>
                                        <td style={{ padding: '8px 12px', textAlign: 'right', color: '#374151' }}>
                                            {ticket.currency === 'USD' ? `$ ${item.price.toLocaleString('tr-TR')}` : formatCurrency(item.price)}
                                        </td>
                                        <td style={{ padding: '8px 12px', textAlign: 'center', color: '#374151' }}>{item.quantity}</td>
                                        <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 600, color: '#111827' }}>
                                            {ticket.currency === 'USD' ? `$ ${(item.price * item.quantity).toLocaleString('tr-TR')}` : formatCurrency(item.price * item.quantity)}
                                        </td>
                                    </tr>
                                ))}

                                {fallbackItems.length === 1 && (
                                    <>
                                        <tr>
                                            <td style={{ padding: '12px', color: 'transparent' }}>.</td>
                                            <td></td>
                                            <td></td>
                                            <td></td>
                                        </tr>
                                        <tr style={{ borderBottom: '1px solid #f3f4f6' }}>
                                            <td style={{ padding: '12px', color: 'transparent' }}>.</td>
                                            <td></td>
                                            <td></td>
                                            <td></td>
                                        </tr>
                                    </>
                                )}

                                <tr>
                                    <td colSpan={2}></td>
                                    <td style={{ textAlign: 'right', padding: '12px 12px 8px 12px', fontWeight: 600, color: '#4b5563' }}>Ara Toplam</td>
                                    <td style={{ textAlign: 'right', padding: '12px 12px 8px 12px', fontWeight: 600, color: '#374151' }}>
                                        {ticket.currency === 'USD' ? `$ ${subtotal.toLocaleString('tr-TR')}` : formatCurrency(subtotal)}
                                    </td>
                                </tr>
                                <tr style={{ background: '#EFF6FF' }}>
                                    <td colSpan={2}></td>
                                    <td style={{ textAlign: 'right', padding: '10px 12px', fontWeight: 800, color: '#1e40af' }}>Toplam Fiyat</td>
                                    <td style={{ textAlign: 'right', padding: '10px 12px', fontWeight: 800, color: '#1e40af', fontSize: '14px' }}>
                                        {ticket.currency === 'USD' ? `$ ${grandTotal.toLocaleString('tr-TR')}` : formatCurrency(grandTotal)}
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>

                    {/* Bottom Section: Footer notes & Signatures */}
                    <div>
                        {/* Payment Info & Legal Terms */}
                        <div style={{ marginBottom: '30px' }}>
                            <div style={{ fontSize: '12px', fontWeight: 700, color: '#111827', marginBottom: '12px' }}>
                                Ödeme teslimatta nakit olarak alınır.
                            </div>

                            <div style={{ fontSize: '11px', color: '#374151', lineHeight: '1.6' }}>
                                <div style={{ fontWeight: 800, color: '#111827', marginBottom: '4px' }}>Yasal Şartlar</div>
                                <div style={{ display: 'flex', gap: '4px', marginBottom: '3px' }}>
                                    <span>-</span>
                                    <span>Ekran değişim işlemi ORIGINAL yedek parçalar kullanılarak yapılır ve değişen parçalar için 12 Ay garanti verilir.</span>
                                </div>
                                <div style={{ display: 'flex', gap: '4px', marginBottom: '3px' }}>
                                    <span>-</span>
                                    <span>Onarım işlemi stoklu ürünler için 4-5 iş günüdür.</span>
                                </div>
                                <div style={{ display: 'flex', gap: '4px', marginBottom: '3px' }}>
                                    <span>-</span>
                                    <span>Müşteri tarafından belirtilen arıza dışında bir arıza tespit edilirse, ortaya çıkacak maliyet müşteriye yansıtılır.</span>
                                </div>
                                <div style={{ display: 'flex', gap: '4px', marginBottom: '3px' }}>
                                    <span>-</span>
                                    <span><b>Ödeme Kredi kartı veya EFT olursa hizmet bedeli +KDV olarak ödeme alınır.</b></span>
                                </div>
                                <div style={{ display: 'flex', gap: '4px', marginBottom: '3px' }}>
                                    <span>-</span>
                                    <span>Eğer verilen fiyat kabul edilmez veya her hangi bir işlem yapılmaz ise <b>1.000₺ servis hizmet ücreti alınır.</b></span>
                                </div>
                                <div style={{ display: 'flex', gap: '4px', marginBottom: '3px' }}>
                                    <span>-</span>
                                    <span>Bu belge garanti servis formudur . Burada belirtilen ücret KDV hariç nakit indirimli ücretidir.</span>
                                </div>
                            </div>

                            <div style={{ fontSize: '10px', color: '#6b7280', marginTop: '12px', lineHeight: '1.4' }}>
                                Zero Elektronik - Tv Ekran Değişim Servisi<br />
                                05347634654
                            </div>
                        </div>

                        {/* Signatures */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: '20px' }}>
                            <div style={{ textAlign: 'center', width: '200px', fontSize: '13px', fontWeight: 700, color: '#374151' }}>
                                <div style={{ marginBottom: '50px' }}>Teslim Eden</div>
                                <div style={{ borderTop: '1px dashed #d1d5db', width: '100%' }}></div>
                            </div>
                            <div style={{ textAlign: 'center', width: '200px', fontSize: '13px', fontWeight: 700, color: '#374151' }}>
                                <div style={{ marginBottom: '50px' }}>Teslim Alan</div>
                                <div style={{ borderTop: '1px dashed #d1d5db', width: '100%' }}></div>
                            </div>
                        </div>

                        {/* Logo at the very bottom right */}
                        <div style={{ position: 'absolute', bottom: '10mm', right: '10mm' }}>
                            <ZeroLogo size={42} />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
