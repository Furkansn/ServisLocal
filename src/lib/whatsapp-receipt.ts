import { toJpeg } from 'html-to-image';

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

export function generateWhatsAppMessage(ticket: any): string {
    const customerName = ticket?.customer?.name || ticket?.repairer?.name || 'Değerli Müşterimiz';
    const brand = ticket?.brand?.name || '';
    const model = ticket?.model || '';
    const device = [brand, model].filter(Boolean).join(' ');
    const ticketNo = ticket?.ticketNo || '';
    const totalAmount = ticket?.currency === 'USD'
        ? `$ ${Number(ticket?.totalAmount || 0).toLocaleString('tr-TR')}`
        : `${Number(ticket?.totalAmount || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺`;

    let msg = `*ZERO ELEKTRONİK TV TAMİR SERVİSİ*\n`;
    msg += `📄 *Cihaz Servis & Teslim Fişi*\n\n`;
    msg += `*Sayın:* ${customerName}\n`;
    msg += `*Fiş No:* ${ticketNo}\n`;
    if (device) msg += `*Cihaz:* ${device}\n`;
    msg += `*Toplam Tutar:* ${totalAmount}\n`;
    if (ticket?.deviceCondition) {
        msg += `*Cihaz Durumu / Hasar:* ${ticket.deviceCondition}\n`;
    }
    msg += `\nServis fişiniz (PDF) ekte yer almaktadır. İyi günler dileriz.`;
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
    return `${amount.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺`;
}

export function buildWhatsAppTemplateMessage(ticket: any, templateKey: WhatsAppTemplateKey): string {
    const customerName = ticket?.customer?.name || ticket?.repairer?.name || 'Değerli Müşterimiz';
    const brand = ticket?.brand?.name || '';
    const model = ticket?.model || '';
    const device = [brand, model].filter(Boolean).join(' ') || 'TV cihazınız';
    const ticketNo = ticket?.ticketNo || '';
    const total = Number(ticket?.totalAmount || 0);
    const paid = Number(ticket?.paidAmount || 0);
    const remaining = Math.max(0, total - paid);
    const currency = ticket?.currency;

    const header = `*ZERO ELEKTRONİK TV TAMİR SERVİSİ*\n`;
    const refLine = ticketNo ? `*Fiş No:* ${ticketNo}\n*Cihaz:* ${device}\n\n` : `*Cihaz:* ${device}\n\n`;

    switch (templateKey) {
        case 'READY': {
            let msg = `${header}✅ *Cihazınız Teslime Hazır*\n\n`;
            msg += `Sayın *${customerName}*,\n${refLine}`;
            msg += `Cihazınızın tamir ve kontrol işlemleri başarıyla tamamlanmıştır, teslime hazırdır.\n`;
            if (remaining > 0) {
                msg += `\n*Ödenecek Tutar:* ${formatTicketMoney(remaining, currency)}\n`;
            }
            msg += `\nTeslimat planlaması için bu mesaj üzerinden bizimle iletişime geçebilirsiniz. İyi günler dileriz.`;
            return msg;
        }
        case 'OUT_FOR_DELIVERY': {
            let msg = `${header}🚚 *Cihazınız Bugün Dağıtıma Çıkıyor*\n\n`;
            msg += `Sayın *${customerName}*,\n${refLine}`;
            msg += `Cihazınız bugün teslimat için servis aracımızla dağıtıma çıkmaktadır. Ekibimiz adresinize yaklaşırken sizinle iletişime geçecektir.\n`;
            if (remaining > 0) {
                msg += `\n*Teslimatta Ödenecek Kalan Tutar:* ${formatTicketMoney(remaining, currency)}\n`;
            }
            msg += `\nBilginize sunar, iyi günler dileriz.`;
            return msg;
        }
        case 'ON_THE_WAY_PICKUP': {
            let msg = `${header}🚐 *Cihaz Teslim Alma Bilgilendirmesi*\n\n`;
            msg += `Sayın *${customerName}*,\n${refLine}`;
            msg += `Cihazınızı adresinizden teslim almak üzere bugün servis ekibimiz planlanmıştır. Ekibimiz adresinize yaklaşırken sizi arayacaktır.\n\nBilginize sunar, iyi günler dileriz.`;
            return msg;
        }
        case 'RECEIVED': {
            let msg = `${header}📥 *Cihazınız Teslim Alındı*\n\n`;
            msg += `Sayın *${customerName}*,\n${refLine}`;
            msg += `Cihazınız servis ekibimiz tarafından teslim alınmış olup atölye sürecine alınacaktır.\n`;
            if (ticket?.deviceCondition) {
                msg += `\n*Teslim Alınan Durum:* ${ticket.deviceCondition}\n`;
            }
            msg += `\nİşlem tamamlandığında size bilgi vereceğiz. İyi günler dileriz.`;
            return msg;
        }
        case 'PRICE_INFO': {
            let msg = `${header}💰 *Servis Tutar Bilgilendirmesi*\n\n`;
            msg += `Sayın *${customerName}*,\n${refLine}`;
            msg += `*Toplam Tutar:* ${formatTicketMoney(total, currency)}\n`;
            if (paid > 0) {
                msg += `*Alınan Ödeme:* ${formatTicketMoney(paid, currency)}\n`;
            }
            msg += `*Kalan Bakiye:* ${formatTicketMoney(remaining, currency)}\n\n`;
            msg += `Herhangi bir sorunuz olursa bizimle iletişime geçebilirsiniz. İyi günler dileriz.`;
            return msg;
        }
        case 'DELIVERED': {
            let msg = `${header}🎉 *Cihazınız Teslim Edilmiştir*\n\n`;
            msg += `Sayın *${customerName}*,\n${refLine}`;
            msg += `Cihazınız tarafınıza teslim edilmiştir. Bizi tercih ettiğiniz için teşekkür eder, iyi günlerde kullanmanızı dileriz.`;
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
    const waUrl = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
    return true;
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

        const elWidth = receiptElement.offsetWidth || 794;
        const elHeight = receiptElement.offsetHeight || 1123;

        // 1. Capture high-res image of the exact A4 template DOM
        const imgDataUrl = await toJpeg(receiptElement, {
            quality: 0.95,
            pixelRatio: 2,
            backgroundColor: '#ffffff',
            cacheBust: true,
            width: elWidth,
            height: elHeight,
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

        pdf.addImage(imgDataUrl, 'JPEG', offsetX, 0, renderWidth, renderHeight, undefined, 'FAST');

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

        const waUrl = phone
            ? `https://wa.me/${phone}?text=${encodeURIComponent(textMessage)}`
            : `https://wa.me/?text=${encodeURIComponent(textMessage)}`;

        window.open(waUrl, '_blank');
        return { success: true, method: 'wa-link' };
    } catch (err: any) {
        if (err?.name === 'AbortError') {
            return { success: false, method: 'web-share', error: 'Paylaşım iptal edildi.' };
        }
        console.error('Receipt PDF sharing error:', err);
        return { success: false, method: 'fallback', error: err?.message || 'PDF fiş paylaşılamadı.' };
    }
}
