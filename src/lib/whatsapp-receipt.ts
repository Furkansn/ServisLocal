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
