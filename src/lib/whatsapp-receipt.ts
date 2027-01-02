import { toJpeg } from 'html-to-image';
import { drawTvDiagramMarkersOnCanvas, TvDiagramPartKey } from '@/lib/tv-diagram-markers';

export function formatWhatsAppPhone(phone?: string): string {
    if (!phone) return '';
    let digits = phone.replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('0')) {
        digits = '90' + digits.slice(1);
    } else if (!digits.startsWith('90') && digits.length === 10) {
        digits = '90' + digits;
    }
    return digits;
}

function toTurkishTitleCase(text: string): string {
    return text
        .trim()
        .split(/\s+/)
        .map((word) => {
            if (!word) return '';
            const first = word.charAt(0).toLocaleUpperCase('tr-TR');
            const rest = word.slice(1).toLocaleLowerCase('tr-TR');
            return first + rest;
        })
        .join(' ');
}

function getFormattedCustomerName(ticket: any): string {
    const raw = ticket?.customer?.name || ticket?.repairer?.name;
    if (!raw || typeof raw !== 'string' || !raw.trim()) return 'Değerli Müşterimiz';
    return toTurkishTitleCase(raw);
}

function buildWhatsAppUrl(phone: string, message: string): string {
    const encoded = encodeURIComponent(message);
    return phone
        ? `https://api.whatsapp.com/send?phone=${phone}&text=${encoded}`
        : `https://api.whatsapp.com/send?text=${encoded}`;
}

export function generateWhatsAppMessage(ticket: any): string {
    const customerName = getFormattedCustomerName(ticket);
    const brand = ticket?.brand?.name || '';
    const model = ticket?.model || '';
    const device = [brand, model].filter(Boolean).join(' ');
    const ticketNo = ticket?.ticketNo || '';
    const totalAmount = formatTicketMoney(Number(ticket?.totalAmount || 0), ticket?.currency);

    let msg = `*ZERO ELEKTRONİK TV TAMİR SERVİSİ*\n`;
    msg += `------------------------\n`;
    msg += `*CİHAZ SERVİS VE TESLİM FİŞİ*\n\n`;
    msg += `Sayın *${customerName}*,\n\n`;
    if (ticketNo) msg += `- *Fiş No:* ${ticketNo}\n`;
    if (device) msg += `- *Cihaz:* ${device}\n`;
    msg += `- *Toplam Tutar:* ${totalAmount}\n`;
    if (ticket?.deviceCondition) {
        msg += `- *Cihaz Durumu:* ${ticket.deviceCondition}\n`;
    }
    msg += `\nServis fişiniz (PDF) ekte yer almaktadır.\n\n_İyi günler dileriz._`;
    return msg;
}

export type WhatsAppTemplateKey =
    | 'READY'
    | 'OUT_FOR_DELIVERY'
    | 'ON_THE_WAY_PICKUP'
    | 'RECEIVED'
    | 'PRICE_INFO'
    | 'DELIVERED';

export interface WhatsAppTemplateMeta {
    key: WhatsAppTemplateKey;
    icon: string;
    label: string;
    shortDesc: string;
}

export const WHATSAPP_MESSAGE_TEMPLATES: WhatsAppTemplateMeta[] = [
    {
        key: 'READY',
        icon: '✅',
        label: 'Cihazınız Hazır',
        shortDesc: 'Onarım tamamlandı, teslime hazır bilgisi',
    },
    {
        key: 'OUT_FOR_DELIVERY',
        icon: '🚚',
        label: 'Bugün Dağıtımda',
        shortDesc: 'Cihaz bugün teslimat için dağıtıma çıktı',
    },
    {
        key: 'ON_THE_WAY_PICKUP',
        icon: '🚐',
        label: 'Alıma Geliyoruz',
        shortDesc: 'Servis ekibi bugün cihazı almaya gelecek',
    },
    {
        key: 'RECEIVED',
        icon: '📥',
        label: 'Cihaz Teslim Alındı',
        shortDesc: 'Cihazın teslim alındığı ve kayda geçtiği bilgisi',
    },
    {
        key: 'PRICE_INFO',
        icon: '💰',
        label: 'Tutar & Bakiye Bilgisi',
        shortDesc: 'Toplam tutar, ödenen ve kalan bakiye özeti',
    },
    {
        key: 'DELIVERED',
        icon: '🎉',
        label: 'Teslim Edildi / Teşekkür',
        shortDesc: 'Teslimat sonrası teşekkür ve garanti hatırlatması',
    },
];

function formatTicketMoney(amount: number, currency?: string): string {
    if (currency === 'USD') {
        return `$ ${amount.toLocaleString('tr-TR')}`;
    }
    return `${amount.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} TL`;
}

export function buildWhatsAppTemplateMessage(ticket: any, templateKey: WhatsAppTemplateKey): string {
    const customerName = getFormattedCustomerName(ticket);
    const brand = ticket?.brand?.name || '';
    const model = ticket?.model || '';
    const device = [brand, model].filter(Boolean).join(' ') || 'TV cihazınız';
    const ticketNo = ticket?.ticketNo || '';
    const total = Number(ticket?.totalAmount || 0);
    const paid = Number(ticket?.paidAmount || 0);
    const remaining = Math.max(0, total - paid);
    const currency = ticket?.currency;

    const header = `*ZERO ELEKTRONİK TV TAMİR SERVİSİ*\n------------------------\n`;
    const infoLines = [
        ticketNo ? `- *Fiş No:* ${ticketNo}` : null,
        `- *Cihaz:* ${device}`,
    ].filter(Boolean).join('\n');

    switch (templateKey) {
        case 'READY': {
            let msg = `${header}*CİHAZINIZ TESLİME HAZIR*\n\n`;
            msg += `Sayın *${customerName}*,\n\n`;
            msg += `${infoLines}\n`;
            if (remaining > 0) {
                msg += `- *Ödenecek Tutar:* ${formatTicketMoney(remaining, currency)}\n`;
            }
            msg += `\nCihazınızın onarım ve test işlemleri başarıyla tamamlanmıştır, teslime hazırdır.\n\n`;
            msg += `Teslimat planlaması için bu mesaj üzerinden bize dönüş yapabilirsiniz.\n\n`;
            msg += `_İyi günler dileriz._`;
            return msg;
        }
        case 'OUT_FOR_DELIVERY': {
            let msg = `${header}*CİHAZINIZ BUGÜN DAĞITIMA ÇIKIYOR*\n\n`;
            msg += `Sayın *${customerName}*,\n\n`;
            msg += `${infoLines}\n`;
            if (remaining > 0) {
                msg += `- *Teslimatta Ödenecek Tutar:* ${formatTicketMoney(remaining, currency)}\n`;
            }
            msg += `\nCihazınız bugün teslimat için servis aracımızla dağıtıma çıkmaktadır. Ekibimiz adresinize yaklaşırken sizinle iletişime geçecektir.\n\n`;
            msg += `_Bilginize sunar, iyi günler dileriz._`;
            return msg;
        }
        case 'ON_THE_WAY_PICKUP': {
            let msg = `${header}*CİHAZ TESLİM ALMA BİLGİLENDİRMESİ*\n\n`;
            msg += `Sayın *${customerName}*,\n\n`;
            msg += `${infoLines}\n\n`;
            msg += `Cihazınızı adresinizden teslim almak üzere bugün servis ekibimiz planlanmıştır. Ekibimiz adresinize yaklaşırken sizi arayacaktır.\n\n`;
            msg += `_Bilginize sunar, iyi günler dileriz._`;
            return msg;
        }
        case 'RECEIVED': {
            let msg = `${header}*CİHAZINIZ TESLİM ALINDI*\n\n`;
            msg += `Sayın *${customerName}*,\n\n`;
            msg += `${infoLines}\n`;
            if (ticket?.deviceCondition) {
                msg += `- *Teslim Alınan Durum:* ${ticket.deviceCondition}\n`;
            }
            msg += `\nCihazınız servis ekibimiz tarafından teslim alınmış olup atölye sürecine alınacaktır. İşlem tamamlandığında size bilgi vereceğiz.\n\n`;
            msg += `_İyi günler dileriz._`;
            return msg;
        }
        case 'PRICE_INFO': {
            let msg = `${header}*SERVİS TUTAR BİLGİLENDİRMESİ*\n\n`;
            msg += `Sayın *${customerName}*,\n\n`;
            msg += `${infoLines}\n`;
            msg += `- *Toplam Tutar:* ${formatTicketMoney(total, currency)}\n`;
            if (paid > 0) {
                msg += `- *Alınan Ödeme:* ${formatTicketMoney(paid, currency)}\n`;
            }
            msg += `- *Kalan Bakiye:* ${formatTicketMoney(remaining, currency)}\n\n`;
            msg += `Herhangi bir sorunuz olursa bu mesaj üzerinden bizimle iletişime geçebilirsiniz.\n\n`;
            msg += `_İyi günler dileriz._`;
            return msg;
        }
        case 'DELIVERED': {
            let msg = `${header}*CİHAZINIZ TESLİM EDİLMİŞTİR*\n\n`;
            msg += `Sayın *${customerName}*,\n\n`;
            msg += `${infoLines}\n\n`;
            msg += `Cihazınız tarafınıza teslim edilmiştir. Bizi tercih ettiğiniz için teşekkür eder, iyi günlerde kullanmanızı dileriz.\n\n`;
            msg += `_Zero Elektronik TV Tamir Servisi_`;
            return msg;
        }
    }
}

export function openWhatsAppTemplate(ticket: any, templateKey: WhatsAppTemplateKey): boolean {
    const phone = formatWhatsAppPhone(ticket?.customer?.phone || ticket?.repairer?.phone);
    if (!phone) {
        alert('Bu müşteriye ait geçerli bir telefon numarası bulunamadı.');
        return false;
    }
    const message = buildWhatsAppTemplateMessage(ticket, templateKey);
    const waUrl = buildWhatsAppUrl(phone, message);
    window.open(waUrl, '_blank', 'noopener,noreferrer');
    return true;
}

/**
 * Loads an image source cleanly and renders it onto a right-sized transparent PNG canvas
 * so jsPDF can embed it natively without hitting iOS Safari's SVG foreignObject image limits.
 */
async function rasterizeImageElement(
    src: string,
    targetPixelWidth: number,
    targetPixelHeight: number,
    tvMarkers?: TvDiagramPartKey[]
): Promise<{ dataUrl: string; naturalWidth: number; naturalHeight: number } | null> {
    if (!src) return null;

    const img = await new Promise<HTMLImageElement | null>((resolve) => {
        const el = new Image();
        if (!src.startsWith('data:')) {
            el.crossOrigin = 'anonymous';
        }
        el.onload = () => resolve(el);
        el.onerror = () => resolve(null);
        el.src = src;
    });

    if (!img || !img.naturalWidth || !img.naturalHeight) return null;

    try {
        if (typeof img.decode === 'function') {
            await img.decode();
        }
    } catch {
        // Ignore decode rejection if already loaded
    }

    // Scale to 2x display resolution (capped at 1400px) for sharp print quality & small PDF size
    const maxDim = 1400;
    const scale = Math.min(
        2,
        maxDim / Math.max(targetPixelWidth, targetPixelHeight, 1),
        Math.max(img.naturalWidth / Math.max(targetPixelWidth, 1), img.naturalHeight / Math.max(targetPixelHeight, 1), 1)
    );
    const canvasW = Math.max(1, Math.round(targetPixelWidth * scale));
    const canvasH = Math.max(1, Math.round(targetPixelHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Fit with exact object-fit: contain proportions
    const imgAspect = img.naturalWidth / img.naturalHeight;
    const boxAspect = canvasW / canvasH;
    let drawW = canvasW;
    let drawH = canvasH;
    let drawX = 0;
    let drawY = 0;

    if (imgAspect > boxAspect) {
        drawH = canvasW / imgAspect;
        drawY = (canvasH - drawH) / 2;
    } else {
        drawW = canvasH * imgAspect;
        drawX = (canvasW - drawW) / 2;
    }

    ctx.clearRect(0, 0, canvasW, canvasH);
    ctx.drawImage(img, drawX, drawY, drawW, drawH);

    if (tvMarkers && tvMarkers.length > 0) {
        drawTvDiagramMarkersOnCanvas(ctx, drawX, drawY, drawW, drawH, tvMarkers);
    }

    return {
        dataUrl: canvas.toDataURL('image/png'),
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
    };
}

/**
 * Renders the receipt DOM element into an A4 PDF file and shares it via:
 * 1. Mobile Web Share API (native share sheet → WhatsApp with PDF attached directly)
 * 2. Desktop fallback: Downloads the A4 PDF file + opens customer's WhatsApp chat with message
 */
export async function shareReceiptViaWhatsApp({
    receiptElement,
    ticket,
}: {
    receiptElement: HTMLElement;
    ticket: any;
}): Promise<{ success: boolean; method: 'web-share' | 'wa-link' | 'fallback'; error?: string }> {
    try {
        const phone = formatWhatsAppPhone(ticket?.customer?.phone || ticket?.repairer?.phone);
        const textMessage = generateWhatsAppMessage(ticket);
        const safeTicketNo = String(ticket?.ticketNo || 'zero').replace(/[^a-zA-Z0-9_-]/g, '');
        const filename = `Servis-Fisi-${safeTicketNo}.pdf`;

        const containerRect = receiptElement.getBoundingClientRect();
        const elWidth = receiptElement.offsetWidth || Math.round(containerRect.width) || 794;
        const elHeight = receiptElement.offsetHeight || Math.round(containerRect.height) || 1123;

        // Collect all <img> elements and their exact coordinates relative to the receipt root
        const imgNodes = Array.from(receiptElement.querySelectorAll('img'));
        const imgDescriptors = imgNodes
            .map((imgEl) => {
                const rect = imgEl.getBoundingClientRect();
                const src = imgEl.getAttribute('src') || imgEl.src;
                const rawMarkers = imgEl.getAttribute('data-tv-markers') || '';
                const tvMarkers = rawMarkers
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean) as TvDiagramPartKey[];
                return {
                    src,
                    x: rect.left - containerRect.left,
                    y: rect.top - containerRect.top,
                    width: rect.width || imgEl.offsetWidth,
                    height: rect.height || imgEl.offsetHeight,
                    tvMarkers,
                };
            })
            .filter((d) => Boolean(d.src) && d.width > 0 && d.height > 0);

        // 1. Capture text, tables, shapes & dividers WITHOUT <img> nodes so the SVG stays tiny
        //    and never hits iOS Safari's foreignObject image decoding/size limits.
        const baseImgDataUrl = await toJpeg(receiptElement, {
            quality: 0.95,
            pixelRatio: 2,
            backgroundColor: '#ffffff',
            width: elWidth,
            height: elHeight,
            filter: (node) => {
                if (node instanceof Element) {
                    if (node.tagName.toUpperCase() === 'IMG') return false;
                    if (node.getAttribute('data-tv-diagram-overlay') === 'true') return false;
                }
                return true;
            },
        });

        // 2. Build crisp A4 PDF (210mm x 297mm) using jsPDF
        const { jsPDF } = await import('jspdf');
        const pdf = new jsPDF({
            orientation: 'portrait',
            unit: 'mm',
            format: 'a4',
            compress: true,
        });

        const pageWidth = 210;
        const pageHeight = 297;
        const imgRatio = elHeight / elWidth;
        let renderWidth = pageWidth;
        let renderHeight = pageWidth * imgRatio;

        if (renderHeight > pageHeight) {
            renderHeight = pageHeight;
            renderWidth = pageHeight / imgRatio;
        }
        const offsetX = (pageWidth - renderWidth) / 2;

        // Layer 1: Text, tables, dividers, shapes
        pdf.addImage(baseImgDataUrl, 'JPEG', offsetX, 0, renderWidth, renderHeight, undefined, 'FAST');

        // Layer 2: Stamp every logo & TV diagram natively into jsPDF (100% reliable on iOS/Android)
        const pxToMmX = renderWidth / elWidth;
        const pxToMmY = renderHeight / elHeight;

        for (const desc of imgDescriptors) {
            try {
                const raster = await rasterizeImageElement(desc.src, desc.width, desc.height, desc.tvMarkers);
                if (!raster) continue;
                const xMm = offsetX + desc.x * pxToMmX;
                const yMm = desc.y * pxToMmY;
                const wMm = desc.width * pxToMmX;
                const hMm = desc.height * pxToMmY;
                pdf.addImage(raster.dataUrl, 'PNG', xMm, yMm, wMm, hMm, undefined, 'FAST');
            } catch (imgErr) {
                console.warn('Could not embed receipt image into PDF:', imgErr);
            }
        }

        const pdfBlob = pdf.output('blob');
        const pdfFile = new File([pdfBlob], filename, { type: 'application/pdf' });

        // 3. Mobile / Supported browsers: Native Web Share API with PDF file
        if (
            typeof navigator !== 'undefined' &&
            typeof navigator.share === 'function' &&
            typeof navigator.canShare === 'function' &&
            navigator.canShare({ files: [pdfFile] })
        ) {
            try {
                await navigator.share({
                    title: `Servis Fişi - ${ticket?.ticketNo || ''}`,
                    text: textMessage,
                    files: [pdfFile],
                });
                return { success: true, method: 'web-share' };
            } catch (shareErr: any) {
                if (shareErr?.name === 'AbortError') {
                    return { success: false, method: 'web-share', error: 'Paylaşım iptal edildi.' };
                }
                // Some mobile browsers reject files+text together; retry with file-only share
                await navigator.share({
                    title: `Servis Fişi - ${ticket?.ticketNo || ''}`,
                    files: [pdfFile],
                });
                return { success: true, method: 'web-share' };
            }
        }

        // 4. Desktop / Fallback: Download A4 PDF + open customer's WhatsApp chat
        const pdfUrl = URL.createObjectURL(pdfBlob);
        const link = document.createElement('a');
        link.href = pdfUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(pdfUrl), 5000);

        const waUrl = buildWhatsAppUrl(phone, textMessage);

        window.open(waUrl, '_blank', 'noopener,noreferrer');
        return { success: true, method: 'wa-link' };
    } catch (err: any) {
        if (err?.name === 'AbortError') {
            return { success: false, method: 'web-share', error: 'Paylaşım iptal edildi.' };
        }
        console.error('Receipt PDF sharing error:', err);
        return { success: false, method: 'fallback', error: err?.message || 'PDF fiş paylaşılamadı.' };
    }
}
