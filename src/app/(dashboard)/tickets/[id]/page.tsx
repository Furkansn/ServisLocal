'use client';

import { useState, useEffect, useTransition } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { getTicketById, changeTicketStatus, addOperationToRepairItems, removeOperationFromRepairItems, updateTicketNotes, updateTicketDeviceCondition, updateTicketCurrencyAndPrices, getTicketAuditLogs } from '@/actions/tickets';
import { addPayment, deletePayment, closeTicket, closeWithoutPayment } from '@/actions/payments';
import { createServiceRecord } from '@/actions/service-records';
import { getProductsByCategory, addAccessoryToTicket, removeAccessoryFromTicket } from '@/actions/products';
import { getContactNotes, addContactNote } from '@/actions/contact-notes';
import { getPersonnelByRole } from '@/actions/personnel';
import { getAccounts } from '@/actions/collections';
import { STATUS_LABELS, STATUS_COLORS, getNextStatuses, isReadOnly } from '@/lib/state-machine';
import { CUSTOMER_TYPE_LABELS, SERVICE_RECORD_TYPE_LABELS, REQUEST_TYPE_LABELS, PRIORITY_LABELS, PAYMENT_METHOD_LABELS, OPERATION_TYPE_LABELS, formatDate, formatDateTime, formatCurrency, parseCurrencyInput, getLocalDateString } from '@/lib/constants';
import { getSystemUsdRate } from '@/actions/currency';
import { TicketStatus, Role } from '@prisma/client';
import { getReceiptTemplate } from '@/actions/template';
import { PrintableReceipt } from '@/components/print/PrintableReceipt';
import { shareReceiptViaWhatsApp } from '@/lib/whatsapp-receipt';
import { WhatsAppQuickMenu } from '@/components/whatsapp/WhatsAppQuickMenu';
import { useModulePermission } from '@/hooks/useModulePermission';
import { useRef } from 'react';

type Ticket = Awaited<ReturnType<typeof getTicketById>>;

export default function TicketDetailPage() {
    const params = useParams();
    const router = useRouter();
    const { data: session } = useSession();
    const { isReadOnly: isTicketsReadOnly } = useModulePermission('tickets');
    const ticketId = params.id as string;
    const [ticket, setTicket] = useState<Ticket>(null);
    const [isPending, startTransition] = useTransition();
    const [showPayment, setShowPayment] = useState(false);
    const [showAudit, setShowAudit] = useState(false);
    const [auditLogs, setAuditLogs] = useState<any[]>([]);
    const [isSharingReceipt, setIsSharingReceipt] = useState(false);
    const [receiptTemplate, setReceiptTemplate] = useState<any>(null);
    const hiddenReceiptRef = useRef<HTMLDivElement>(null);

    const handleShareReceipt = async () => {
        if (!ticket || !hiddenReceiptRef.current) return;
        setIsSharingReceipt(true);
        try {
            await shareReceiptViaWhatsApp({
                receiptElement: hiddenReceiptRef.current,
                ticket,
            });
        } catch (err: any) {
            alert('Fiş gönderilemedi: ' + (err.message || err));
        } finally {
            setIsSharingReceipt(false);
        }
    };

    // Contact notes state
    const [contactNotes, setContactNotes] = useState<any[]>([]);
    const [newNoteText, setNewNoteText] = useState('');
    const [noteLoading, setNoteLoading] = useState(false);
    const [noteError, setNoteError] = useState('');

    // Operation Price Modal State
    const [showOpModal, setShowOpModal] = useState(false);
    const [selectedOp, setSelectedOp] = useState<any | null>(null);
    const [opPriceInput, setOpPriceInput] = useState('');
    const [opLabelInput, setOpLabelInput] = useState('');
    const [opError, setOpError] = useState('');

    // Ticket Note Edit State
    const [isEditingTicketNote, setIsEditingTicketNote] = useState(false);
    const [ticketNoteInput, setTicketNoteInput] = useState('');
    const [isSavingTicketNote, setIsSavingTicketNote] = useState(false);

    // Device Condition Edit State
    const [isEditingDeviceCondition, setIsEditingDeviceCondition] = useState(false);
    const [deviceConditionInput, setDeviceConditionInput] = useState('');
    const [isSavingDeviceCondition, setIsSavingDeviceCondition] = useState(false);

    // Currency conversion state
    const [showCurrencyModal, setShowCurrencyModal] = useState(false);
    const [targetCurrency, setTargetCurrency] = useState<'TRY' | 'USD'>('TRY');
    const [usdExchangeRate, setUsdExchangeRate] = useState<string>('');
    const [convertingItems, setConvertingItems] = useState<{ type: string; price: string; customType?: string }[]>([]);
    const [isSavingCurrency, setIsSavingCurrency] = useState(false);
    const [currencyError, setCurrencyError] = useState('');

    const openCurrencyModal = async () => {
        const currentCurrency = ((ticket as any)?.currency || 'TRY') as 'TRY' | 'USD';
        const nextTarget = currentCurrency === 'USD' ? 'TRY' : 'USD';
        setTargetCurrency(nextTarget);
        setCurrencyError('');

        // Fetch system-wide manual USD rate
        let activeRate = 48.60;
        try {
            const fetchedRate = await getSystemUsdRate();
            if (fetchedRate > 0) activeRate = fetchedRate;
        } catch {
            // Fallback to 48.60
        }

        setUsdExchangeRate(activeRate.toString());

        const parsedItems: any[] = (ticket as any)?.repairItems
            ? (typeof (ticket as any).repairItems === 'string'
                ? (() => { try { return JSON.parse((ticket as any).repairItems); } catch (e) { return []; } })()
                : Array.isArray((ticket as any).repairItems) ? (ticket as any).repairItems : [])
            : [];

        const sourceItems = parsedItems.length > 0 ? parsedItems : [{
            type: ticket?.requestType || 'SCREEN_CHANGE',
            price: ticket?.repairPrice || 0
        }];

        // If converting USD to TRY, auto-calculate with active system rate so user sees result immediately
        if (currentCurrency === 'USD' && nextTarget === 'TRY' && activeRate > 0) {
            const autoConverted = sourceItems.map((item: any) => {
                const originalPrice = Number(String(item.price).replace(/\./g, '').replace(',', '.') || 0);
                const convertedPrice = Math.round(originalPrice * activeRate);
                return {
                    type: item.type,
                    price: convertedPrice ? convertedPrice.toLocaleString('tr-TR') : '0',
                    customType: item.customType
                };
            });
            setConvertingItems(autoConverted);
        } else {
            setConvertingItems(sourceItems.map(i => ({
                type: i.type,
                price: String(i.price || ''),
                customType: i.customType
            })));
        }

        setShowCurrencyModal(true);
    };

    const handleApplyExchangeRate = () => {
        const rate = parseFloat(usdExchangeRate.replace(',', '.'));
        if (!rate || isNaN(rate) || rate <= 0) {
            setCurrencyError('Lütfen geçerli bir kur değeri giriniz (Örn: 38.50)');
            return;
        }
        setCurrencyError('');

        const parsedItems: any[] = (ticket as any)?.repairItems
            ? (typeof (ticket as any).repairItems === 'string'
                ? (() => { try { return JSON.parse((ticket as any).repairItems); } catch (e) { return []; } })()
                : Array.isArray((ticket as any).repairItems) ? (ticket as any).repairItems : [])
            : [];

        const sourceItems = parsedItems.length > 0 ? parsedItems : [{ type: ticket?.requestType || 'SCREEN_CHANGE', price: ticket?.repairPrice || 0 }];

        const updated = sourceItems.map((item: any) => {
            const originalPrice = Number(String(item.price).replace(/\./g, '').replace(',', '.') || 0);
            let convertedPrice = 0;
            if (targetCurrency === 'TRY') {
                convertedPrice = Math.round(originalPrice * rate);
            } else {
                convertedPrice = Number((originalPrice / rate).toFixed(2));
            }
            return {
                type: item.type,
                price: convertedPrice ? convertedPrice.toLocaleString('tr-TR') : '0',
                customType: item.customType
            };
        });
        setConvertingItems(updated);
    };

    const handleSaveCurrencyAndPrices = async () => {
        if (!ticket) return;
        setIsSavingCurrency(true);
        setCurrencyError('');

        try {
            const totalPrice = convertingItems.reduce((acc, item) => {
                const clean = String(item.price).replace(/\./g, '').replace(',', '.');
                return acc + Number(clean || 0);
            }, 0);

            const itemsToSave = convertingItems.map(item => {
                const clean = String(item.price).replace(/\./g, '').replace(',', '.');
                return {
                    type: item.type,
                    price: Number(clean || 0),
                    customType: item.customType
                };
            });

            const currentCurr = (ticket as any)?.currency || 'TRY';
            const note = `Fiyat / Para Birimi güncellendi (${currentCurr} -> ${targetCurrency}: ${targetCurrency === 'USD' ? '$' : '₺'}${totalPrice})`;

            const res = await updateTicketCurrencyAndPrices({
                ticketId,
                currency: targetCurrency,
                repairPrice: totalPrice,
                repairItems: itemsToSave,
                conversionNote: note,
            });

            if (res && !res.success && res.error) {
                setCurrencyError(res.error);
                return;
            }

            setShowCurrencyModal(false);
            loadTicket();
        } catch (err: any) {
            setCurrencyError(err.message || 'Fiyat güncellenirken bir hata oluştu');
        } finally {
            setIsSavingCurrency(false);
        }
    };

    const handleSaveDeviceCondition = async () => {
        setIsSavingDeviceCondition(true);
        try {
            await updateTicketDeviceCondition(ticketId, deviceConditionInput);
            setIsEditingDeviceCondition(false);
            loadTicket();
        } catch (err: any) {
            alert(err.message || 'Cihaz fiziksel durumu kaydedilemedi');
        } finally {
            setIsSavingDeviceCondition(false);
        }
    };

    const handleSaveTicketNotes = async () => {
        setIsSavingTicketNote(true);
        try {
            await updateTicketNotes(ticketId, ticketNoteInput);
            setIsEditingTicketNote(false);
            loadTicket();
        } catch (err: any) {
            alert(err.message || 'Not kaydedilemedi');
        } finally {
            setIsSavingTicketNote(false);
        }
    };

    // Accessory Form
    const [showAccessory, setShowAccessory] = useState(false);
    const [accessories, setAccessories] = useState<any[]>([]);
    const [selectedAcs, setSelectedAcs] = useState('');
    const [acsQty, setAcsQty] = useState(1);
    const [acsPrice, setAcsPrice] = useState('');
    const [acsError, setAcsError] = useState('');

    // Service record form
    const [showServiceForm, setShowServiceForm] = useState(false);
    const [srvType, setSrvType] = useState<'PICKUP' | 'DELIVERY'>('PICKUP');
    const [srvDate, setSrvDate] = useState(getLocalDateString());
    const [srvPersonnelId, setSrvPersonnelId] = useState('');
    const [srvNotes, setSrvNotes] = useState('');
    const [servicePersonnel, setServicePersonnel] = useState<any[]>([]);
    const [srvError, setSrvError] = useState('');

    // Payment form
    const [payMethod, setPayMethod] = useState('CASH');
    const [payAccountId, setPayAccountId] = useState('');
    const [accounts, setAccounts] = useState<any[]>([]);
    const [payAmount, setPayAmount] = useState('');
    const [payNotes, setPayNotes] = useState('');
    const [payError, setPayError] = useState('');
    const [isSubmittingPay, setIsSubmittingPay] = useState(false);

    const handlePayMethodChange = (newMethod: string, currentAccounts: any[] = accounts) => {
        setPayMethod(newMethod);
        const matching = currentAccounts.filter(acc => acc.type === newMethod);
        if (matching.length === 1) {
            setPayAccountId(matching[0].id);
        } else {
            setPayAccountId('');
        }
    };

    const openPaymentModal = () => {
        if (isUsdRepairer) {
            alert('⚠️ Fiş tutarı Dolar ($) olarak kayıtlıdır. Ödeme alabilmek için lütfen önce "TL Fiyatına Çevir" butonuyla fiş tutarını TL\'ye çeviriniz.');
            return;
        }
        setPayError('');
        setPayAmount(remaining > 0 ? remaining.toString() : '');
        setPayNotes('');
        const defaultMethod = 'CASH';
        handlePayMethodChange(defaultMethod, accounts);
        setShowPayment(true);
    };

    const loadTicket = () => {
        startTransition(async () => {
            const data = await getTicketById(ticketId);
            setTicket(data);
        });
    };

    useEffect(() => {
        loadTicket();
        getReceiptTemplate('a4')
            .then((res) => {
                if (res) setReceiptTemplate(res);
            })
            .catch((err) => console.error('Error loading receipt template:', err));
    }, [ticketId]);

    useEffect(() => {
        getProductsByCategory('ACCESSORY').then(setAccessories);
        getPersonnelByRole(Role.SERVICE_STAFF).then((staff) => {
            setServicePersonnel(staff);
            if (staff.length === 1) {
                setSrvPersonnelId(staff[0].id);
            }
        });
        getAccounts().then((accs) => {
            setAccounts(accs);
            const matching = accs.filter((acc: any) => acc.type === 'CASH');
            if (matching.length === 1) {
                setPayAccountId(matching[0].id);
            }
        });
    }, []);

    // Auto refresh
    useEffect(() => {
        const interval = setInterval(loadTicket, 15000);
        return () => clearInterval(interval);
    }, [ticketId]);

    const [selectedPhoto, setSelectedPhoto] = useState<any>(null);

    const currentPhotoIndex = (ticket?.photos && selectedPhoto)
        ? ticket.photos.findIndex((p: any) => p.id === selectedPhoto.id)
        : -1;

    const handlePrevPhoto = () => {
        if (!ticket?.photos || ticket.photos.length === 0) return;
        const prevIdx = currentPhotoIndex > 0 ? currentPhotoIndex - 1 : ticket.photos.length - 1;
        setSelectedPhoto(ticket.photos[prevIdx]);
    };

    const handleNextPhoto = () => {
        if (!ticket?.photos || ticket.photos.length === 0) return;
        const nextIdx = currentPhotoIndex < ticket.photos.length - 1 ? currentPhotoIndex + 1 : 0;
        setSelectedPhoto(ticket.photos[nextIdx]);
    };

    useEffect(() => {
        if (!selectedPhoto || !ticket?.photos || ticket.photos.length <= 1) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'ArrowLeft') handlePrevPhoto();
            else if (e.key === 'ArrowRight') handleNextPhoto();
            else if (e.key === 'Escape') setSelectedPhoto(null);
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedPhoto, ticket?.photos, currentPhotoIndex]);

    const handleDownload = (url: string, filename: string) => {
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    if (!ticket) {
        return (
            <div className="loading-container">
                <div className="spinner spinner-lg" />
            </div>
        );
    }

    const userRoles = (session?.user as any)?.roles || [];
    const isManager = userRoles.includes('OPERATOR') || userRoles.includes('COMPANY_ADMIN') || userRoles.includes('SUPER_ADMIN');
    const isClosed = ticket.status === TicketStatus.TAMAMLANDI;
    const readOnly = isTicketsReadOnly || isReadOnly(ticket.status) || (isClosed && !isManager);
    const nextStatuses = isTicketsReadOnly || (isClosed && !isManager) ? [] : getNextStatuses(ticket.status);
    const remaining = Number(ticket.totalAmount) - Number(ticket.paidAmount);
    const customerName = ticket.customer?.name || ticket.repairer?.name || '-';
    const customerPhone = ticket.customer?.phone || ticket.repairer?.phone || '';
    const isUsdRepairer = ticket.customerType === 'REPAIRER' && (ticket as any)?.currency === 'USD';

    const handleStatusChange = async (newStatus: TicketStatus) => {
        try {
            await changeTicketStatus(ticketId, newStatus);
            loadTicket();
        } catch (err: any) {
            alert(err.message);
        }
    };

    const handleAddAccessory = async () => {
        if (isUsdRepairer) {
            setAcsError('Fiş Dolar ($) cinsindedir. Aksesuar satışı yapabilmek için lütfen önce "TL Fiyatına Çevir" butonuyla fiş tutarını TL\'ye çeviriniz.');
            return;
        }
        setAcsError('');
        if (!selectedAcs) return setAcsError('Aksesuar seçiniz');
        if (acsQty <= 0) return setAcsError('Geçerli bir miktar girin');
        if (!acsPrice || Number(acsPrice) < 0) return setAcsError('Geçerli bir fiyat girin');

        try {
            await addAccessoryToTicket({
                ticketId,
                productId: selectedAcs,
                quantity: acsQty,
                unitPrice: Number(acsPrice),
            });
            setShowAccessory(false);
            setSelectedAcs('');
            setAcsQty(1);
            setAcsPrice('');
            loadTicket();
        } catch (err: any) {
            setAcsError(err.message);
        }
    };

    const handleAddPayment = async () => {
        if (isUsdRepairer) {
            setPayError('Fiş Dolar ($) cinsindedir. Ödeme alabilmek için lütfen önce "TL Fiyatına Çevir" butonuyla fiş tutarını TL\'ye çeviriniz.');
            return;
        }
        setPayError('');
        const amount = parseCurrencyInput(payAmount);
        if (!amount || amount <= 0) {
            setPayError('Geçerli bir tutar girin');
            return;
        }
        if (isSubmittingPay) return;
        setIsSubmittingPay(true);
        try {
            await addPayment({
                ticketId,
                method: payMethod,
                accountId: payAccountId || undefined,
                amount,
                notes: payNotes || undefined,
            });
            setPayAmount('');
            setPayNotes('');
            setPayAccountId('');
            setShowPayment(false);
            loadTicket();
        } catch (err: any) {
            setPayError(err.message);
        } finally {
            setIsSubmittingPay(false);
        }
    };

    const handleDeletePayment = async (paymentId: string) => {
        if (!confirm('Bu ödeme kaydını silmek istediğinize emin misiniz?')) return;
        try {
            await deletePayment(paymentId);
            loadTicket();
        } catch (err: any) {
            alert(err.message);
        }
    };

    const handleRemoveAccessory = async (accessoryId: string, name: string) => {
        if (!confirm(`"${name}" aksesuar satışını iptal edip stoğa iade etmek istediğinize emin misiniz?`)) return;
        try {
            await removeAccessoryFromTicket(accessoryId);
            loadTicket();
        } catch (err: any) {
            alert(err.message);
        }
    };

    const handleCloseTicket = async () => {
        try {
            await closeTicket(ticketId);
            loadTicket();
        } catch (err: any) {
            alert(err.message);
        }
    };

    const handleCloseWithoutPayment = async () => {
        if (!confirm('Ödeme almadan kapatmak istediğinize emin misiniz?')) return;
        try {
            await closeWithoutPayment(ticketId);
            loadTicket();
        } catch (err: any) {
            alert(err.message);
        }
    };

    const loadAuditLogs = async () => {
        const logs = await getTicketAuditLogs(ticketId);
        setAuditLogs(logs);
        setShowAudit(true);
    };

    const PHOTO_TYPE_LABELS: Record<string, string> = {
        BROKEN_DEVICE: '📸 Arızalı Cihaz',
        BARCODE: '🔖 Barkod',
        WORKING_DEVICE: '✅ Çalışır Hali',
        OTHER: '📷 Diğer',
    };

    const handleAddOpPrice = async () => {
        if (!selectedOp || !opPriceInput) return;
        const priceNum = parseFloat(opPriceInput);
        if (isNaN(priceNum) || priceNum < 0) {
            setOpError('Lütfen geçerli bir tutar girin.');
            return;
        }
        try {
            await addOperationToRepairItems(
                ticketId,
                selectedOp.id,
                opLabelInput || OPERATION_TYPE_LABELS[selectedOp.operationType as keyof typeof OPERATION_TYPE_LABELS] || selectedOp.operationType,
                priceNum
            );
            setShowOpModal(false);
            setSelectedOp(null);
            setOpPriceInput('');
            setOpLabelInput('');
            loadTicket();
        } catch (err: any) {
            setOpError(err.message);
        }
    };

    const handleRemoveOpPrice = async (opId: string) => {
        if (confirm('Bu işlemin tutarını fiş kalemlerinden çıkarmak istiyor musunuz?')) {
            try {
                await removeOperationFromRepairItems(ticketId, opId);
                loadTicket();
            } catch (err: any) {
                alert(err.message);
            }
        }
    };

    const handleAddContactNote = async () => {
        const contactId = ticket?.customerId || ticket?.repairerId;
        const contactType = ticket?.customerType === 'REPAIRER' ? 'REPAIRER' : 'CUSTOMER';
        if (!contactId || !newNoteText.trim()) return;

        setNoteLoading(true);
        setNoteError('');
        try {
            await addContactNote(contactId, contactType, newNoteText.trim(), ticketId);
            setNewNoteText('');
            const updatedNotes = await getContactNotes(contactId, contactType, ticketId);
            setContactNotes(updatedNotes);
        } catch (err: any) {
            setNoteError(err.message);
        } finally {
            setNoteLoading(false);
        }
    };

    const handlePrintLabel = () => {
        const existing = document.getElementById('roll-print-iframe');
        if (existing) existing.remove();

        const iframe = document.createElement('iframe');
        iframe.id = 'roll-print-iframe';
        iframe.style.position = 'fixed';
        iframe.style.left = '-9999px';
        iframe.style.top = '-9999px';
        iframe.style.width = '800px';
        iframe.style.height = '800px';
        iframe.style.opacity = '0';
        iframe.style.pointerEvents = 'none';
        iframe.style.border = '0px';
        iframe.src = `/print/ticket/${ticketId}?format=roll&autoPrint=1`;

        document.body.appendChild(iframe);
    };

    return (
        <div>
            {/* Header */}
            <div className="page-header">
                <div>
                    <div className="flex items-center gap-3">
                        <h1 className="page-title">{ticket.ticketNo} {ticket.serviceRecords?.length > 0 && '🚗'}</h1>
                        <span
                            className="badge"
                            style={{
                                background: `${STATUS_COLORS[ticket.status]}20`,
                                color: STATUS_COLORS[ticket.status],
                                fontSize: 'var(--font-size-sm)',
                            }}
                        >
                            {STATUS_LABELS[ticket.status]}
                        </span>
                        <span className={`badge badge-priority-${ticket.priority}`}>
                            {PRIORITY_LABELS[ticket.priority]}
                        </span>
                        {ticket.closedWithoutPayment && (
                            <span className="badge badge-danger">⚠ Ödemesiz Kapatıldı</span>
                        )}
                    </div>
                    <p className="page-subtitle">
                        {CUSTOMER_TYPE_LABELS[ticket.customerType as 'INDIVIDUAL' | 'REPAIRER']} · {formatDateTime(ticket.createdAt)} · {ticket.createdBy.name}
                    </p>
                </div>
                <div className="flex gap-2">
                    <button className="btn btn-secondary btn-sm" onClick={handlePrintLabel}>🏷️ Etiket Yazdır</button>
                    <button className="btn btn-secondary btn-sm" onClick={() => window.open(`/print/ticket/${ticketId}`, '_blank')}>🖨️ Fiş Yazdır</button>
                    <button
                        className="btn btn-sm"
                        onClick={handleShareReceipt}
                        disabled={isSharingReceipt}
                        style={{
                            background: '#25D366',
                            color: '#ffffff',
                            borderColor: '#25D366',
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                        }}
                        title="Müşteriye WhatsApp Üzerinden Resmi A4 PDF Fiş Gönder"
                    >
                        {isSharingReceipt ? '⏳ PDF Hazırlanıyor...' : '📄 Fişi Gönder (PDF)'}
                    </button>
                    <WhatsAppQuickMenu ticket={ticket} />
                    {!readOnly && (
                        <button className="btn btn-secondary btn-sm" onClick={() => router.push(`/tickets/${ticketId}/edit`)}>✏️ Düzenle</button>
                    )}
                    <button className="btn btn-ghost btn-sm" onClick={loadAuditLogs}>📋 Log</button>
                    <button className="btn btn-secondary btn-sm" onClick={loadTicket}>🔄</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => router.back()}>← Geri</button>
                </div>
            </div>

            {ticket.status === TicketStatus.IPTAL && (
                <div style={{ padding: 'var(--space-3)', background: 'var(--color-danger-bg)', color: 'var(--color-danger)', borderRadius: 'var(--radius-md)', marginBottom: 'var(--space-4)' }}>
                    ⚠️ Bu kayıt iptal edilmiştir. Değişiklik yapılamaz.
                </div>
            )}

            {isClosed && !isManager && (
                <div style={{ padding: 'var(--space-3)', background: 'rgba(239, 68, 68, 0.15)', color: '#f87171', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: 'var(--radius-md)', marginBottom: 'var(--space-4)', fontWeight: 600 }}>
                    🔒 Bu fiş tamamlandığı (kapatıldığı) için düzenleme yetkisi sadece Servis Müdürü'ne aittir.
                </div>
            )}

            {isClosed && isManager && (
                <div style={{ padding: 'var(--space-3)', background: 'rgba(59, 130, 246, 0.15)', color: '#60a5fa', border: '1px solid rgba(59, 130, 246, 0.3)', borderRadius: 'var(--radius-md)', marginBottom: 'var(--space-4)', fontWeight: 600 }}>
                    ℹ️ Bu fiş tamamlanmıştır. Servis Müdürü yetkiniz ile düzenleme yapabilirsiniz.
                </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 'var(--space-4)' }}>
                {/* Main Content */}
                <div>
                    {/* Customer/Repairer Info */}
                    <div className="card" style={{ marginBottom: 'var(--space-4)' }}>
                        <div className="card-header">
                            <h3 className="card-title">👤 {ticket.customerType === 'INDIVIDUAL' ? 'Müşteri' : 'Tamirci'} Bilgileri</h3>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
                            <div>
                                <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>Ad Soyad</div>
                                <div style={{ fontWeight: 600 }}>{customerName}</div>
                            </div>
                            <div>
                                <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>Telefon</div>
                                <a href={`tel:${customerPhone}`} style={{ fontWeight: 600 }}>{customerPhone}</a>
                            </div>
                            {(ticket.customer?.city || ticket.repairer?.city) && (
                                <div>
                                    <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>İl/İlçe</div>
                                    <div>{ticket.customer?.city || ticket.repairer?.city} / {ticket.customer?.district || ticket.repairer?.district}</div>
                                </div>
                            )}
                            {(ticket.customer?.address || ticket.repairer?.address) && (
                                <div>
                                    <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>Adres</div>
                                    <div>{ticket.customer?.address || ticket.repairer?.address}</div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Device Info */}
                    <div className="card" style={{ marginBottom: 'var(--space-4)' }}>
                        <div className="card-header">
                            <h3 className="card-title">📺 Cihaz Bilgileri</h3>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 'var(--space-3)' }}>
                            <div>
                                <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>Marka</div>
                                <div style={{ fontWeight: 600 }}>{ticket.brand.name}</div>
                            </div>
                            <div>
                                <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>Model</div>
                                <div style={{ fontWeight: 600 }}>{ticket.model}</div>
                            </div>
                            <div>
                                <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>Seri No</div>
                                <div>{ticket.serialNo || '-'}</div>
                            </div>
                            <div>
                                <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>Talep Türü</div>
                                <div>{REQUEST_TYPE_LABELS[ticket.requestType]}</div>
                            </div>
                            <div>
                                <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>Garanti</div>
                                <div>{ticket.hasWarranty ? '✅ Servis Garantili' : '❌ Yok'}</div>
                            </div>
                        </div>
                    </div>

                    {/* Cihaz Fiziksel Durumu / Çizik & Hasar Notu */}
                    <div className="card" style={{ marginBottom: 'var(--space-4)', borderLeft: '4px solid #f59e0b' }}>
                        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 className="card-title" style={{ fontSize: '14px', color: '#d97706', display: 'flex', alignItems: 'center', gap: '6px', margin: 0 }}>
                                🔍 Cihaz Fiziksel Durumu / Hasar Bilgisi
                            </h3>
                            {!readOnly && !isEditingDeviceCondition && (
                                <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    style={{ fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#d97706', fontWeight: 600 }}
                                    onClick={() => {
                                        setDeviceConditionInput(ticket.deviceCondition || '');
                                        setIsEditingDeviceCondition(true);
                                    }}
                                >
                                    ✏️ {ticket.deviceCondition ? 'Düzenle' : 'Durum Ekle'}
                                </button>
                            )}
                        </div>

                        {isEditingDeviceCondition ? (
                            <div style={{ marginTop: '8px' }}>
                                <input
                                    type="text"
                                    className="form-input"
                                    value={deviceConditionInput}
                                    onChange={(e) => setDeviceConditionInput(e.target.value)}
                                    placeholder="Örn: Arka kapak kırık, ekranda çizikler var..."
                                    style={{ fontSize: '13px', marginBottom: '8px', width: '100%' }}
                                    autoFocus
                                />
                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                                    <button
                                        type="button"
                                        className="btn btn-secondary btn-sm"
                                        onClick={() => setIsEditingDeviceCondition(false)}
                                        disabled={isSavingDeviceCondition}
                                    >
                                        İptal
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn-primary btn-sm"
                                        onClick={handleSaveDeviceCondition}
                                        disabled={isSavingDeviceCondition}
                                        style={{ background: '#d97706', borderColor: '#d97706' }}
                                    >
                                        {isSavingDeviceCondition ? 'Kaydediliyor...' : '💾 Durumu Kaydet'}
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div style={{ padding: 'var(--space-3)', background: 'rgba(245, 158, 11, 0.08)', borderRadius: 'var(--radius-md)', fontSize: '13px', color: 'var(--text-primary)', fontWeight: 500, marginTop: '8px' }}>
                                {ticket.deviceCondition || <span style={{ color: 'var(--text-tertiary)', fontStyle: 'italic' }}>Henüz cihaz fiziksel durum bilgisi girilmemiş. Düzenlemek için sağdaki 'Durum Ekle' butonuna tıklayın.</span>}
                            </div>
                        )}
                    </div>

                    {/* Fiş Notu */}
                    <div className="card" style={{ marginBottom: 'var(--space-4)' }}>
                        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 className="card-title">📝 Fiş Notu</h3>
                            {!readOnly && !isEditingTicketNote && (
                                <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    style={{ fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--brand-primary)', fontWeight: 600 }}
                                    onClick={() => {
                                        setTicketNoteInput(ticket.notes || '');
                                        setIsEditingTicketNote(true);
                                    }}
                                >
                                    ✏️ {ticket.notes ? 'Düzenle' : 'Not Ekle'}
                                </button>
                            )}
                        </div>

                        {isEditingTicketNote ? (
                            <div style={{ marginTop: '8px' }}>
                                <textarea
                                    className="form-textarea"
                                    rows={3}
                                    value={ticketNoteInput}
                                    onChange={(e) => setTicketNoteInput(e.target.value)}
                                    placeholder="Fiş notunu buraya yazın..."
                                    style={{ fontSize: '13px', marginBottom: '8px', width: '100%' }}
                                />
                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                                    <button
                                        type="button"
                                        className="btn btn-secondary btn-sm"
                                        onClick={() => setIsEditingTicketNote(false)}
                                        disabled={isSavingTicketNote}
                                    >
                                        İptal
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn-primary btn-sm"
                                        onClick={handleSaveTicketNotes}
                                        disabled={isSavingTicketNote}
                                    >
                                        {isSavingTicketNote ? 'Kaydediliyor...' : '💾 Notu Kaydet'}
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div style={{ padding: 'var(--space-3)', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-md)', fontSize: '14px', whiteSpace: 'pre-wrap' }}>
                                {ticket.notes ? ticket.notes : <span style={{ color: 'var(--text-tertiary)', fontStyle: 'italic' }}>Henüz bir fiş notu eklenmemiş.</span>}
                            </div>
                        )}
                    </div>

                    {/* Service Record Notes */}
                    {ticket.serviceRecords.some(sr => sr.notes) && (
                        <div className="card" style={{ marginBottom: 'var(--space-4)' }}>
                            <div className="card-header">
                                <h3 className="card-title">📝 Servis Notları</h3>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                                {ticket.serviceRecords.filter(sr => sr.notes).map(sr => (
                                    <div key={sr.id} style={{
                                        padding: 'var(--space-3)',
                                        background: 'var(--bg-tertiary)',
                                        borderRadius: 'var(--radius-md)',
                                        borderLeft: `4px solid ${sr.type === 'PICKUP' ? 'var(--brand-primary)' : 'var(--color-success)'}`
                                    }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 'var(--space-1)' }}>
                                            <span style={{ fontSize: 'var(--font-size-xs)', fontWeight: 600 }}>
                                                {SERVICE_RECORD_TYPE_LABELS[sr.type]}
                                            </span>
                                            <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>
                                                {sr.assignedPersonnel?.name} · {formatDate(sr.scheduledDate)}
                                            </span>
                                        </div>
                                        <div style={{ fontSize: 'var(--font-size-sm)' }}>{sr.notes}</div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}



                    {/* Operations */}
                    {ticket.operations.length > 0 && (
                        <div className="card" style={{ marginBottom: 'var(--space-4)' }}>
                            <h3 className="card-title" style={{ marginBottom: 'var(--space-3)' }}>🔧 Tamir İşlemleri</h3>
                            {(() => {
                                const parsedRepairItems: any[] = ticket?.repairItems
                                    ? (typeof ticket.repairItems === 'string'
                                        ? (() => { try { return JSON.parse(ticket.repairItems); } catch (e) { return []; } })()
                                        : Array.isArray(ticket.repairItems) ? ticket.repairItems : [])
                                    : [];

                                return ticket.operations.map((op) => {
                                    const pricedItem = parsedRepairItems.find((item: any) => item.operationId === op.id);

                                    return (
                                        <div key={op.id} style={{
                                            padding: 'var(--space-3)',
                                            background: 'var(--bg-tertiary)',
                                            borderRadius: 'var(--radius-md)',
                                            marginBottom: 'var(--space-2)',
                                        }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                                    <span style={{ fontWeight: 600 }}>{OPERATION_TYPE_LABELS[op.operationType]}</span>
                                                    {pricedItem && (
                                                        <span style={{
                                                            fontSize: '11px',
                                                            fontWeight: 700,
                                                            padding: '2px 8px',
                                                            borderRadius: '12px',
                                                            background: '#dcfce7',
                                                            color: '#15803d',
                                                            border: '1px solid #86efac',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: '4px'
                                                        }}>
                                                            💰 ₺{formatCurrency(Number(pricedItem.price))} (Fiyata Eklendi)
                                                        </span>
                                                    )}
                                                </div>
                                                <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>{op.performedBy.name}</span>
                                            </div>

                                            {op.removedPart && <div style={{ fontSize: 'var(--font-size-sm)', marginTop: '4px' }}>Çıkan: {op.removedPart}</div>}
                                            {op.installedProduct && <div style={{ fontSize: 'var(--font-size-sm)', marginTop: '2px' }}>Takılan: {op.installedProduct.name}</div>}
                                            {op.notes && <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: 'var(--space-1)' }}>{op.notes}</div>}

                                            {/* Action to Add / Remove Price */}
                                            {!readOnly && (
                                                <div style={{ marginTop: '8px', paddingTop: '6px', borderTop: '1px dashed var(--border-primary)', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                                                    {pricedItem ? (
                                                        <button
                                                            className="btn btn-ghost btn-sm"
                                                            style={{ color: 'var(--color-danger)', fontSize: '11px', padding: '2px 8px' }}
                                                            onClick={() => handleRemoveOpPrice(op.id)}
                                                        >
                                                            🗑️ Fiyat Kalemini Çıkar
                                                        </button>
                                                    ) : (
                                                        <button
                                                            className="btn btn-secondary btn-sm"
                                                            style={{ fontSize: '12px', padding: '3px 10px', display: 'flex', alignItems: 'center', gap: '4px' }}
                                                            onClick={() => {
                                                                setSelectedOp(op);
                                                                setOpLabelInput(OPERATION_TYPE_LABELS[op.operationType] || op.operationType);
                                                                setOpPriceInput('');
                                                                setOpError('');
                                                                setShowOpModal(true);
                                                            }}
                                                        >
                                                            ➕ Fiyata / Kaleme Ekle
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                });
                            })()}
                        </div>
                    )}
                </div>

                {/* Sidebar Actions */}
                <div>
                    {/* Actions Card */}
                    {!readOnly && (
                        <div className="card" style={{ marginBottom: 'var(--space-4)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
                                <h3 className="card-title" style={{ margin: 0 }}>⚡ İşlemler</h3>
                                <div style={{ textAlign: 'right' }}>
                                    <div style={{ fontSize: '10px', color: 'var(--text-tertiary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: '2px' }}>
                                        🛠 Tamir Durumu
                                    </div>
                                    <div>
                                        {ticket.status === 'IPTAL'
                                            ? <span style={{ color: 'var(--color-danger)', fontWeight: 700, fontSize: '13px' }}>❌ İptal Edildi</span>
                                            : (ticket.operations.length > 0 || ['TAMIR_TAMAMLANDI', 'TESLIMAT_SERVIS_ISTENDI', 'TESLIM_EDILDI', 'ODEME_BEKLIYOR', 'TAMAMLANDI'].includes(ticket.status))
                                                ? <span style={{ color: 'var(--color-success)', fontWeight: 700, fontSize: '13px' }}>✅ Tamamlandı</span>
                                                : <span style={{ color: 'var(--color-warning)', fontWeight: 700, fontSize: '13px' }}>⏳ Devam Ediyor</span>}
                                    </div>
                                </div>
                            </div>

                            {/* Status transitions */}
                            {nextStatuses.length > 0 && (
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label className="form-label">Durum Güncelle</label>
                                    <select
                                        className="form-select"
                                        value={ticket.status}
                                        onChange={(e) => {
                                            if (e.target.value && e.target.value !== ticket.status) handleStatusChange(e.target.value as TicketStatus);
                                        }}
                                    >
                                        <option value="">— Seçiniz —</option>
                                        {nextStatuses.map((ns) => (
                                            <option key={ns} value={ns}>
                                                {STATUS_LABELS[ns]}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            <div className="form-group" style={{ marginBottom: 0 }}>
                                <button className="btn btn-primary btn-block" onClick={() => {
                                    setSrvError('');
                                    if (servicePersonnel.length === 1) {
                                        setSrvPersonnelId(servicePersonnel[0].id);
                                    }
                                    setShowServiceForm(true);
                                }}>🚗 Servis Talebi Oluştur</button>
                            </div>

                            <div className="form-group" style={{ marginBottom: 0, marginTop: 'var(--space-2)' }}>
                                <button
                                    className="btn btn-secondary btn-block"
                                    disabled={isUsdRepairer}
                                    onClick={() => {
                                        if (isUsdRepairer) {
                                            alert('⚠️ Fiş tutarı Dolar ($) olarak kayıtlıdır. Aksesuar satışı ekleyebilmek için lütfen önce Finansal Özet kısmındaki "TL Fiyatına Çevir" butonuyla fişi TL\'ye çeviriniz.');
                                            return;
                                        }
                                        setShowAccessory(true);
                                    }}
                                    title={isUsdRepairer ? 'Aksesuar satışı için önce TL fiyatına çeviriniz' : 'Aksesuar Satışı Ekle'}
                                    style={{
                                        opacity: isUsdRepairer ? 0.6 : 1,
                                        cursor: isUsdRepairer ? 'not-allowed' : 'pointer'
                                    }}
                                >
                                    🛍 Aksesuar Satışı Ekle {isUsdRepairer && '(Önce TL\'ye Çevirin)'}
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Financial Summary */}
                    <div className="card" style={{ marginBottom: 'var(--space-4)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
                            <h3 className="card-title" style={{ margin: 0 }}>💰 Finansal Özet</h3>
                            {ticket.customerType === 'REPAIRER' && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    {((ticket as any)?.currency === 'USD') ? (
                                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                            <span style={{
                                                background: '#ecfdf5',
                                                color: '#065f46',
                                                border: '1px solid #a7f3d0',
                                                padding: '2px 8px',
                                                borderRadius: '12px',
                                                fontSize: '11px',
                                                fontWeight: 700,
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '4px'
                                            }}>
                                                💵 $ USD Fişi
                                            </span>
                                            <span
                                                style={{
                                                    cursor: 'help',
                                                    fontSize: '11px',
                                                    color: '#047857',
                                                    background: '#d1fae5',
                                                    border: '1px solid #6ee7b7',
                                                    borderRadius: '50%',
                                                    width: '18px',
                                                    height: '18px',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    fontWeight: 700,
                                                }}
                                                title={`Bu fiş $${Number(ticket.repairPrice || 0).toLocaleString('tr-TR')} USD olarak belirlenmiştir. Cihaz teslim edilirken yukarıdaki 'TL Fiyatına Çevir' butonuyla güncel kurdan TL tutarına dönüştürebilirsiniz.`}
                                            >
                                                ℹ
                                            </span>
                                        </div>
                                    ) : (
                                        <span style={{
                                            background: 'var(--bg-tertiary)',
                                            color: 'var(--text-secondary)',
                                            border: '1px solid var(--border-primary)',
                                            padding: '2px 8px',
                                            borderRadius: '12px',
                                            fontSize: '11px',
                                            fontWeight: 700
                                        }}>
                                            ₺ TL
                                        </span>
                                    )}

                                    {!readOnly && (
                                        <button
                                            type="button"
                                            className={`btn ${((ticket as any)?.currency === 'USD') ? 'btn-primary' : 'btn-secondary'} btn-xs`}
                                            style={{
                                                fontSize: '11px',
                                                padding: '2px 8px',
                                                background: ((ticket as any)?.currency === 'USD') ? '#10b981' : undefined,
                                                borderColor: ((ticket as any)?.currency === 'USD') ? '#10b981' : undefined,
                                            }}
                                            onClick={openCurrencyModal}
                                        >
                                            {((ticket as any)?.currency === 'USD') ? '🔄 TL Fiyatına Çevir' : '✏️ Fiyatı / Kuru Düzenle'}
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>

                        {isUsdRepairer && (
                            <div style={{
                                padding: '8px 10px',
                                background: 'rgba(245, 158, 11, 0.1)',
                                border: '1px solid rgba(245, 158, 11, 0.3)',
                                borderRadius: '8px',
                                fontSize: '11.5px',
                                color: '#d97706',
                                marginBottom: '12px',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px'
                            }}>
                                <span>⚠️</span>
                                <span>Fiş <strong>Dolar ($)</strong> cinsindedir. Aksesuar satışı ve ödeme alabilmek için <strong>TL Fiyatına Çevir</strong> butonu ile TL tutarını belirleyiniz.</span>
                            </div>
                        )}

                        {(((ticket as any).repairItems && typeof (ticket as any).repairItems === 'string' ? JSON.parse((ticket as any).repairItems) : (ticket as any).repairItems) as any[])?.length > 0 ? (
                            (((ticket as any).repairItems && typeof (ticket as any).repairItems === 'string' ? JSON.parse((ticket as any).repairItems) : (ticket as any).repairItems) as any[]).map((item, idx) => (
                                <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 'var(--space-2)' }}>
                                    <span style={{ color: 'var(--text-secondary)' }}>{REQUEST_TYPE_LABELS[item.type as keyof typeof REQUEST_TYPE_LABELS] || item.type || 'Tamir Tutarı'}</span>
                                    <span style={{ fontWeight: 600, color: (ticket.customerType === 'REPAIRER' && (ticket as any)?.currency === 'USD') ? '#10b981' : 'inherit' }}>
                                        {(ticket.customerType === 'REPAIRER' && (ticket as any)?.currency === 'USD') ? `$ ${Number(item.price).toLocaleString('tr-TR')}` : formatCurrency(Number(item.price))}
                                    </span>
                                </div>
                            ))
                        ) : (
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 'var(--space-2)' }}>
                                <span style={{ color: 'var(--text-secondary)' }}>Tamir Ücreti</span>
                                <span style={{ fontWeight: 600, color: (ticket.customerType === 'REPAIRER' && (ticket as any)?.currency === 'USD') ? '#10b981' : 'inherit' }}>
                                    {(ticket.customerType === 'REPAIRER' && (ticket as any)?.currency === 'USD') ? `$ ${Number(ticket.repairPrice || 0).toLocaleString('tr-TR')}` : formatCurrency(Number(ticket.repairPrice || 0))}
                                </span>
                            </div>
                        )}

                        {ticket.accessories.length > 0 && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 'var(--space-2)' }}>
                                <span style={{ color: 'var(--text-secondary)' }}>Aksesuarlar (₺)</span>
                                <span style={{ fontWeight: 500 }}>
                                    {formatCurrency(ticket.accessories.reduce((acc, item) => acc + Number(item.totalPrice), 0))}
                                </span>
                            </div>
                        )}

                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 'var(--space-2)', paddingTop: 'var(--space-2)', borderTop: '1px solid var(--border-primary)' }}>
                            <span style={{ fontWeight: 600 }}>Genel Toplam</span>
                            <span style={{ fontWeight: 700, color: (ticket.customerType === 'REPAIRER' && (ticket as any)?.currency === 'USD') ? '#10b981' : 'inherit' }}>
                                {(ticket.customerType === 'REPAIRER' && (ticket as any)?.currency === 'USD') ? `$ ${Number(ticket.repairPrice || 0).toLocaleString('tr-TR')}` : formatCurrency(Number(ticket.totalAmount))}
                            </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 'var(--space-2)' }}>
                            <span style={{ color: 'var(--text-secondary)' }}>Ödenen</span>
                            <span style={{ fontWeight: 700, color: 'var(--color-success)' }}>{formatCurrency(Number(ticket.paidAmount))}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 'var(--space-2)', borderTop: '1px solid var(--border-primary)' }}>
                            <span style={{ fontWeight: 600 }}>Kalan Borç</span>
                            <span style={{ fontWeight: 700, color: remaining > 0 ? 'var(--color-danger)' : 'var(--color-success)' }}>
                                {(ticket.customerType === 'REPAIRER' && (ticket as any)?.currency === 'USD') ? `$ ${Number(ticket.repairPrice || 0).toLocaleString('tr-TR')} (TL'ye Çevrilmeli)` : formatCurrency(remaining)}
                            </span>
                        </div>
                        <div className="payment-bar">
                            <div className="payment-bar-fill" style={{ width: `${Number(ticket.totalAmount) > 0 ? (Number(ticket.paidAmount) / Number(ticket.totalAmount)) * 100 : 0}%` }} />
                        </div>

                        {/* Payment actions */}
                        {!readOnly && (
                            <div style={{ marginTop: 'var(--space-3)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                                <button
                                    className="btn btn-primary btn-sm btn-block"
                                    disabled={isUsdRepairer}
                                    onClick={() => {
                                        if (isUsdRepairer) {
                                            alert('⚠️ Fiş tutarı Dolar ($) olarak kayıtlıdır. Ödeme alabilmek için lütfen önce "TL Fiyatına Çevir" butonuyla fiş tutarını TL\'ye çeviriniz.');
                                            return;
                                        }
                                        openPaymentModal();
                                    }}
                                    title={isUsdRepairer ? 'Tamirci fişlerinde Dolar fiyatı TL\'ye çevrilmeden ödeme alınamaz' : 'Ödeme Al'}
                                    style={{
                                        opacity: isUsdRepairer ? 0.6 : 1,
                                        cursor: isUsdRepairer ? 'not-allowed' : 'pointer'
                                    }}
                                >
                                    💳 Ödeme Al {isUsdRepairer && '(Önce TL\'ye Çevirin)'}
                                </button>

                                {ticket.status === TicketStatus.ODEME_BEKLIYOR && (
                                    <>
                                        {remaining <= 0 && !isUsdRepairer && (
                                            <button className="btn btn-success btn-sm btn-block" onClick={handleCloseTicket}>
                                                ✅ Fişi Kapat
                                            </button>
                                        )}
                                        <button className="btn btn-ghost btn-sm btn-block" style={{ color: 'var(--color-danger)' }} onClick={handleCloseWithoutPayment}>
                                            Ödeme Almadan Kapat
                                        </button>
                                    </>
                                )}
                            </div>
                        )}

                        <div style={{ marginTop: 'var(--space-2)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                            <button className="btn btn-secondary btn-sm btn-block" onClick={() => window.open(`/print/ticket/${ticketId}`, '_blank')}>
                                🖨️ Fişi Yazdır / İndir
                            </button>
                        </div>

                        {/* Payments list */}
                        {ticket.payments.length > 0 && (
                            <div style={{ marginTop: 'var(--space-3)' }}>
                                <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginBottom: 'var(--space-2)' }}>Alınan Ödemeler</div>
                                {ticket.payments.map((p) => {
                                    const hoursSinceCreation = (new Date().getTime() - new Date(p.createdAt).getTime()) / (1000 * 60 * 60);
                                    const userRoles = (session?.user as any)?.roles || [];
                                    const isManager = userRoles.includes('OPERATOR') || userRoles.includes('COMPANY_ADMIN') || userRoles.includes('SUPER_ADMIN');
                                    const canDelete = !p.isApproved && (hoursSinceCreation <= 24 || isManager);

                                    return (
                                        <div key={p.id} style={{
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            padding: '6px 0',
                                            borderBottom: '1px solid var(--border-primary)',
                                            fontSize: 'var(--font-size-sm)',
                                        }}>
                                            <div>
                                                <div style={{ fontWeight: 500, display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                    <span>{PAYMENT_METHOD_LABELS[p.method as keyof typeof PAYMENT_METHOD_LABELS] || p.method}</span>
                                                    {p.isApproved ? (
                                                        <span className="badge badge-success" style={{ fontSize: '10px' }} title="Müdür tarafından onaylanıp teslim alındı (Değiştirilemez)">✅ Onaylı</span>
                                                    ) : (
                                                        <span className="badge badge-warning" style={{ fontSize: '10px' }}>⏳ Onay Bekliyor</span>
                                                    )}
                                                </div>
                                                <div style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>
                                                    {formatDateTime(p.createdAt)}
                                                </div>
                                            </div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                <span style={{ fontWeight: 700, color: 'var(--color-success)' }}>{formatCurrency(Number(p.amount))}</span>
                                                {p.isApproved ? (
                                                    <span style={{ fontSize: '12px', color: 'var(--text-tertiary)' }} title="Müdür tarafından onaylandı ve teslim alındı (Kilitli)">🔒</span>
                                                ) : canDelete ? (
                                                    <button
                                                        className="btn btn-ghost btn-xs"
                                                        onClick={() => handleDeletePayment(p.id)}
                                                        title="Ödemeyi Sil"
                                                        style={{ color: 'var(--color-danger)', fontSize: '12px', padding: '2px 4px' }}
                                                    >
                                                        🗑️
                                                    </button>
                                                ) : (
                                                    <span style={{ fontSize: '11px', color: 'var(--text-tertiary)' }} title="24 saat dolduğu için sadece Servis Müdürü silebilir">⏳ 24s Doldu</span>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Accessories */}
                    {ticket.accessories.length > 0 && (
                        <div className="card" style={{ marginBottom: 'var(--space-4)' }}>
                            <h3 className="card-title" style={{ marginBottom: 'var(--space-3)' }}>🛍 Aksesuar Satışları</h3>
                            {ticket.accessories.map((a: any) => (
                                <div key={a.id} style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    padding: 'var(--space-2) 0',
                                    borderBottom: '1px solid var(--border-primary)',
                                    fontSize: 'var(--font-size-sm)',
                                    gap: '8px'
                                }}>
                                    <div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            <span style={{ fontWeight: 500 }}>{a.product?.name || a.product}</span>
                                            {a.soldBy?.name && (
                                                <span style={{ fontSize: '11px', color: 'var(--text-tertiary)', fontWeight: 400 }}>
                                                    ({a.soldBy.name})
                                                </span>
                                            )}
                                        </div>
                                        <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: '2px' }}>
                                            {a.quantity} adet × {formatCurrency(Number(a.unitPrice))}
                                        </div>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                        <div style={{ fontWeight: 600 }}>{formatCurrency(Number(a.totalPrice))}</div>
                                        {!readOnly && (
                                            <button
                                                type="button"
                                                className="btn btn-ghost btn-xs"
                                                onClick={() => handleRemoveAccessory(a.id, a.product?.name || a.product)}
                                                title="Aksesuar Satışını İptal Et / Stoğa İade Et"
                                                style={{ color: 'var(--color-danger)', fontSize: '11px', padding: '2px 6px' }}
                                            >
                                                🗑️ İptal
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Photos */}
                    {ticket.photos.length > 0 && (
                        <div className="card" style={{ marginBottom: 'var(--space-4)' }}>
                            <h3 className="card-title" style={{ marginBottom: 'var(--space-3)' }}>📷 Fotoğraflar</h3>
                            <div className="photo-grid">
                                {ticket.photos.map((photo) => (
                                    <div key={photo.id} className="photo-card" onClick={() => setSelectedPhoto(photo)} style={{ cursor: 'pointer' }}>
                                        <img src={photo.url} alt={photo.type} loading="lazy" />
                                        <div style={{ fontSize: '10px', textAlign: 'center', marginTop: '4px', color: 'var(--text-tertiary)' }}>
                                            {PHOTO_TYPE_LABELS[photo.type] || photo.type}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Status History (Moved to Far Right Sidebar) */}
                    <div className="card" style={{ marginBottom: 'var(--space-4)' }}>
                        <h3 className="card-title" style={{ marginBottom: 'var(--space-3)' }}>📜 Statü Geçmişi</h3>
                        {ticket.statusHistory.map((sh) => (
                            <div key={sh.id} style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 'var(--space-3)',
                                padding: 'var(--space-2) 0',
                                borderBottom: '1px solid var(--border-primary)',
                                fontSize: 'var(--font-size-sm)',
                                flexWrap: 'wrap'
                            }}>
                                <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', minWidth: '110px' }}>
                                    {formatDateTime(sh.createdAt)}
                                </span>
                                {sh.fromStatus && (
                                    <>
                                        <span className="badge badge-neutral" style={{ fontSize: '10px' }}>{STATUS_LABELS[sh.fromStatus]}</span>
                                        <span>→</span>
                                    </>
                                )}
                                <span className="badge" style={{ background: `${STATUS_COLORS[sh.toStatus]}20`, color: STATUS_COLORS[sh.toStatus], fontSize: '10px' }}>
                                    {STATUS_LABELS[sh.toStatus]}
                                </span>
                                <span style={{ color: 'var(--text-tertiary)', fontSize: '11px' }}>{sh.changedBy.name}</span>
                                {sh.notes && <span style={{ color: 'var(--text-secondary)', fontStyle: 'italic', fontSize: '11px', width: '100%', marginTop: '2px' }}>{sh.notes}</span>}
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* Payment Modal */}
            {showPayment && (
                <div className="modal-overlay" onClick={() => setShowPayment(false)}>
                    <div className="modal" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3 className="modal-title">💳 Ödeme Al</h3>
                            <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setShowPayment(false)}>✕</button>
                        </div>
                        <div className="modal-body">
                            {isUsdRepairer && (
                                <div style={{
                                    padding: '10px 12px',
                                    background: 'rgba(239, 68, 68, 0.1)',
                                    border: '1px solid rgba(239, 68, 68, 0.3)',
                                    borderRadius: '8px',
                                    fontSize: '12px',
                                    color: 'var(--color-danger)',
                                    marginBottom: '14px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '8px'
                                }}>
                                    <span style={{ fontSize: '18px' }}>🚫</span>
                                    <div>
                                        <strong>2. AŞAMA KORUMA:</strong> Bu fiş <strong>Tamirci ve Dolar ($)</strong> cinsindedir. Fiş tutarı güncel kurdan TL'ye çevrilmeden ödeme kaydedilemez!
                                    </div>
                                </div>
                            )}

                            <div style={{ textAlign: 'center', marginBottom: 'var(--space-4)' }}>
                                <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>Kalan Tutar</div>
                                <div style={{ fontSize: 'var(--font-size-2xl)', fontWeight: 800, color: 'var(--color-danger)' }}>
                                    {isUsdRepairer ? `$ ${Number(ticket.repairPrice || 0).toLocaleString('tr-TR')} (USD)` : formatCurrency(remaining)}
                                </div>
                            </div>

                            <div className="form-group">
                                <label className="form-label required">Ödeme Yöntemi</label>
                                <select className="form-select" disabled={isUsdRepairer} value={payMethod} onChange={(e) => handlePayMethodChange(e.target.value)}>
                                    <option value="CASH">Nakit</option>
                                    <option value="BANK_TRANSFER">Havale</option>
                                    <option value="CREDIT_CARD">Kredi Kartı</option>
                                </select>
                            </div>

                            <div className="form-group">
                                <label className="form-label">Aktarılacak Kasa / Banka Hesabı</label>
                                <select className="form-select" disabled={isUsdRepairer} value={payAccountId} onChange={(e) => setPayAccountId(e.target.value)}>
                                    {accounts.filter(acc => acc.type === payMethod).length !== 1 && (
                                        <option value="">
                                            {accounts.filter(acc => acc.type === payMethod).length > 1
                                                ? '— Kasa / Hesap Seçin —'
                                                : '— Otomatik (Varsayılan Kasa) —'}
                                        </option>
                                    )}
                                    {accounts
                                        .filter(acc => acc.type === payMethod)
                                        .map(acc => (
                                            <option key={acc.id} value={acc.id}>{acc.name}</option>
                                        ))}
                                </select>
                            </div>

                            <div className="form-group">
                                <label className="form-label required">Tutar (₺)</label>
                                <input
                                    type="text"
                                    inputMode="decimal"
                                    className="form-input"
                                    disabled={isUsdRepairer}
                                    value={payAmount}
                                    onChange={(e) => setPayAmount(e.target.value)}
                                    placeholder="0.00"
                                />
                            </div>

                            <div className="form-group">
                                <label className="form-label">Not</label>
                                <textarea
                                    className="form-textarea"
                                    disabled={isUsdRepairer}
                                    value={payNotes}
                                    onChange={(e) => setPayNotes(e.target.value)}
                                    placeholder="Ödeme notu..."
                                    rows={2}
                                />
                            </div>

                            {payError && (
                                <div style={{
                                    padding: 'var(--space-2)',
                                    background: 'var(--color-danger-bg)',
                                    color: 'var(--color-danger)',
                                    borderRadius: 'var(--radius-md)',
                                    fontSize: 'var(--font-size-sm)',
                                }}>
                                    {payError}
                                </div>
                            )}
                        </div>
                        <div className="modal-footer">
                            <button className="btn btn-secondary" onClick={() => setShowPayment(false)}>İptal</button>
                            <button
                                className="btn btn-primary"
                                disabled={isUsdRepairer || isSubmittingPay}
                                onClick={handleAddPayment}
                                style={{
                                    opacity: (isUsdRepairer || isSubmittingPay) ? 0.5 : 1,
                                    cursor: (isUsdRepairer || isSubmittingPay) ? 'not-allowed' : 'pointer'
                                }}
                            >
                                {isSubmittingPay ? 'Kaydediliyor...' : 'Ödemeyi Kaydet'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Audit Log Modal */}
            {showAudit && (
                <div className="modal-overlay" onClick={() => setShowAudit(false)}>
                    <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3 className="modal-title">📋 Değişiklik Logları</h3>
                            <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setShowAudit(false)}>✕</button>
                        </div>
                        <div className="modal-body">
                            {auditLogs.length === 0 ? (
                                <p style={{ textAlign: 'center', color: 'var(--text-tertiary)' }}>Log bulunamadı</p>
                            ) : (
                                <div className="table-container">
                                    <table className="table">
                                        <thead>
                                            <tr>
                                                <th>Tarih</th>
                                                <th>İşlem</th>
                                                <th>Alan</th>
                                                <th>Eski</th>
                                                <th>Yeni</th>
                                                <th>Kişi</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {auditLogs.map((log) => (
                                                <tr key={log.id}>
                                                    <td style={{ fontSize: 'var(--font-size-xs)' }}>{formatDateTime(log.createdAt)}</td>
                                                    <td><span className="badge badge-info">{log.action}</span></td>
                                                    <td>{log.field || '-'}</td>
                                                    <td style={{ color: 'var(--color-danger)', fontSize: 'var(--font-size-xs)' }}>{log.oldValue || '-'}</td>
                                                    <td style={{ color: 'var(--color-success)', fontSize: 'var(--font-size-xs)' }}>{log.newValue || '-'}</td>
                                                    <td>{log.changedBy.name}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Service Record Modal */}
            {showServiceForm && (
                <div className="modal-overlay" onClick={() => setShowServiceForm(false)}>
                    <div className="modal" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3 className="modal-title">🚗 Servis Talebi Oluştur</h3>
                            <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setShowServiceForm(false)}>✕</button>
                        </div>
                        <div className="modal-body">
                            <div className="form-group">
                                <label className="form-label">Servis Türü</label>
                                <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                                    <button
                                        type="button"
                                        className={`btn flex-1 ${srvType === 'PICKUP' ? 'btn-primary' : 'btn-secondary'}`}
                                        onClick={() => setSrvType('PICKUP')}
                                    >
                                        📥 Teslim Alma
                                    </button>
                                    <button
                                        type="button"
                                        className={`btn flex-1 ${srvType === 'DELIVERY' ? 'btn-primary' : 'btn-secondary'}`}
                                        onClick={() => setSrvType('DELIVERY')}
                                    >
                                        📤 Teslim Etme
                                    </button>
                                </div>
                            </div>
                            <div className="form-group">
                                <label className="form-label required">Planlanan Tarih</label>
                                <input
                                    type="date"
                                    className="form-input"
                                    value={srvDate}
                                    onChange={(e) => setSrvDate(e.target.value)}
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label">Atanacak Sürücü / Personel</label>
                                <select
                                    className="form-select"
                                    value={srvPersonnelId || (servicePersonnel.length === 1 ? servicePersonnel[0].id : '')}
                                    onChange={(e) => setSrvPersonnelId(e.target.value)}
                                >
                                    <option value="">— Sürücü Seçimi (İsteğe Bağlı) —</option>
                                    {servicePersonnel.map((p) => (
                                        <option key={p.id} value={p.id}>{p.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div className="form-group">
                                <label className="form-label">Servis Notu</label>
                                <textarea
                                    className="form-textarea"
                                    rows={2}
                                    value={srvNotes}
                                    onChange={(e) => setSrvNotes(e.target.value)}
                                    placeholder="Örn: Zili çalmayın, kapıya bırakın, saat 14:00'ten sonra gelin..."
                                />
                            </div>
                            {srvError && (
                                <div style={{
                                    padding: 'var(--space-2)',
                                    background: 'var(--color-danger-bg)',
                                    color: 'var(--color-danger)',
                                    borderRadius: 'var(--radius-md)',
                                    fontSize: 'var(--font-size-sm)',
                                }}>
                                    {srvError}
                                </div>
                            )}
                        </div>
                        <div className="modal-footer">
                            <button className="btn btn-secondary" onClick={() => setShowServiceForm(false)}>İptal</button>
                            <button className="btn btn-primary" onClick={async () => {
                                setSrvError('');
                                if (!srvDate) { setSrvError('Tarih seçiniz'); return; }
                                const assignedId = srvPersonnelId || (servicePersonnel.length === 1 ? servicePersonnel[0].id : '');
                                try {
                                    await createServiceRecord({
                                        ticketId,
                                        type: srvType,
                                        scheduledDate: srvDate,
                                        assignedPersonnelId: assignedId || undefined,
                                        notes: srvNotes || undefined,
                                    });
                                    setShowServiceForm(false);
                                    setSrvPersonnelId(servicePersonnel.length === 1 ? servicePersonnel[0].id : '');
                                    setSrvNotes('');
                                    loadTicket();
                                    alert('Servis talebi oluşturuldu!');
                                } catch (err: any) {
                                    setSrvError(err.message);
                                }
                            }}>Oluştur</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Accessory Modal */}
            {showAccessory && (
                <div className="modal-overlay" onClick={() => setShowAccessory(false)}>
                    <div className="modal" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3 className="modal-title">🛍 Aksesuar Satışı Ekle</h3>
                            <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setShowAccessory(false)}>✕</button>
                        </div>
                        <div className="modal-body">
                            {isUsdRepairer && (
                                <div style={{
                                    padding: '10px 12px',
                                    background: 'rgba(239, 68, 68, 0.1)',
                                    border: '1px solid rgba(239, 68, 68, 0.3)',
                                    borderRadius: '8px',
                                    fontSize: '12px',
                                    color: 'var(--color-danger)',
                                    marginBottom: '14px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '8px'
                                }}>
                                    <span style={{ fontSize: '18px' }}>🚫</span>
                                    <div>
                                        <strong>2. AŞAMA KORUMA:</strong> Bu fiş <strong>Tamirci ve Dolar ($)</strong> cinsindedir. Fiş tutarı güncel kurdan TL'ye çevrilmeden aksesuar satışı yapılamaz!
                                    </div>
                                </div>
                            )}

                            <div className="form-group">
                                <label className="form-label required">Aksesuar Seçimi</label>
                                <select className="form-select" disabled={isUsdRepairer} value={selectedAcs} onChange={(e) => {
                                    setSelectedAcs(e.target.value);
                                    const prod = accessories.find(a => a.id === e.target.value);
                                    if (prod) setAcsPrice(prod.price.toString());
                                }}>
                                    <option value="">— Seçiniz —</option>
                                    {accessories.map(a => (
                                        <option key={a.id} value={a.id}>{a.name} (Stok: {a.stock})</option>
                                    ))}
                                </select>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
                                <div className="form-group">
                                    <label className="form-label required">Miktar</label>
                                    <input type="number" min="1" disabled={isUsdRepairer} className="form-input" value={acsQty} onChange={(e) => setAcsQty(parseInt(e.target.value) || 1)} />
                                </div>
                                <div className="form-group">
                                    <label className="form-label required">Birim Satış Fiyatı (₺)</label>
                                    <input type="number" step="0.01" disabled={isUsdRepairer} className="form-input" value={acsPrice} onChange={(e) => setAcsPrice(e.target.value)} />
                                </div>
                            </div>
                            {acsError && (
                                <div style={{ padding: 'var(--space-2)', background: 'var(--color-danger-bg)', color: 'var(--color-danger)', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-sm)' }}>
                                    {acsError}
                                </div>
                            )}
                        </div>
                        <div className="modal-footer">
                            <button className="btn btn-secondary" onClick={() => setShowAccessory(false)}>İptal</button>
                            <button
                                className="btn btn-primary"
                                disabled={isUsdRepairer}
                                onClick={handleAddAccessory}
                                style={{
                                    opacity: isUsdRepairer ? 0.5 : 1,
                                    cursor: isUsdRepairer ? 'not-allowed' : 'pointer'
                                }}
                            >
                                Aksesuarı Sat
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {/* Photo Lightbox Modal */}
            {selectedPhoto && (
                <div className="modal-overlay" onClick={() => setSelectedPhoto(null)} style={{ zIndex: 9999, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(5px)' }}>
                    <div className="modal modal-lg" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '95vw', maxHeight: '95vh', background: 'transparent', boxShadow: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
                        
                        {/* Close Button */}
                        <button
                            className="btn btn-ghost btn-icon"
                            onClick={() => setSelectedPhoto(null)}
                            style={{
                                position: 'fixed',
                                top: '20px',
                                right: '24px',
                                color: '#fff',
                                fontSize: '28px',
                                background: 'rgba(0,0,0,0.5)',
                                borderRadius: '50%',
                                width: '44px',
                                height: '44px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                zIndex: 10000,
                                cursor: 'pointer',
                                border: '1px solid rgba(255,255,255,0.2)'
                            }}
                            title="Kapat (ESC)"
                        >
                            ✕
                        </button>

                        {/* Photo & Navigation Container */}
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', maxWidth: '1000px' }}>
                            
                            {/* Previous Button */}
                            {ticket?.photos && ticket.photos.length > 1 && (
                                <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); handlePrevPhoto(); }}
                                    style={{
                                        position: 'absolute',
                                        left: '-20px',
                                        background: 'rgba(0,0,0,0.65)',
                                        color: '#fff',
                                        border: '1px solid rgba(255,255,255,0.3)',
                                        borderRadius: '50%',
                                        width: '48px',
                                        height: '48px',
                                        fontSize: '22px',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        zIndex: 10,
                                        transition: 'all 0.15s ease',
                                        boxShadow: '0 4px 12px rgba(0,0,0,0.5)'
                                    }}
                                    title="Önceki Fotoğraf (Sol Ok Tuşu)"
                                >
                                    ◀
                                </button>
                            )}

                            {/* Main Photo Image */}
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', maxWidth: '100%' }}>
                                <img
                                    src={selectedPhoto.url}
                                    alt={selectedPhoto.type}
                                    style={{
                                        maxWidth: '100%',
                                        maxHeight: '70vh',
                                        borderRadius: 'var(--radius-lg)',
                                        boxShadow: '0 20px 40px rgba(0,0,0,0.8)',
                                        objectFit: 'contain'
                                    }}
                                />
                            </div>

                            {/* Next Button */}
                            {ticket?.photos && ticket.photos.length > 1 && (
                                <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); handleNextPhoto(); }}
                                    style={{
                                        position: 'absolute',
                                        right: '-20px',
                                        background: 'rgba(0,0,0,0.65)',
                                        color: '#fff',
                                        border: '1px solid rgba(255,255,255,0.3)',
                                        borderRadius: '50%',
                                        width: '48px',
                                        height: '48px',
                                        fontSize: '22px',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        zIndex: 10,
                                        transition: 'all 0.15s ease',
                                        boxShadow: '0 4px 12px rgba(0,0,0,0.5)'
                                    }}
                                    title="Sonraki Fotoğraf (Sağ Ok Tuşu)"
                                >
                                    ▶
                                </button>
                            )}
                        </div>

                        {/* Floating Info & Download Bar */}
                        <div style={{
                            background: 'rgba(15, 17, 23, 0.85)',
                            backdropFilter: 'blur(10px)',
                            padding: '10px 24px',
                            borderRadius: '30px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '20px',
                            color: '#fff',
                            marginTop: '16px',
                            border: '1px solid rgba(255, 255, 255, 0.15)',
                            boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
                            flexWrap: 'wrap',
                            justifyContent: 'center'
                        }}>
                            {/* Photo Index */}
                            {ticket?.photos && ticket.photos.length > 1 && (
                                <>
                                    <div style={{ textAlign: 'center' }}>
                                        <div style={{ fontSize: '10px', color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Sıra</div>
                                        <div style={{ fontWeight: 700, fontSize: '13px', color: '#f59e0b' }}>{currentPhotoIndex + 1} / {ticket.photos.length}</div>
                                    </div>
                                    <div style={{ width: '1px', height: '20px', background: 'rgba(255,255,255,0.2)' }} />
                                </>
                            )}

                            {/* Photo Type */}
                            <div style={{ textAlign: 'center' }}>
                                <div style={{ fontSize: '10px', color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Fotoğraf Türü</div>
                                <div style={{ fontWeight: 600, fontSize: '13px' }}>{PHOTO_TYPE_LABELS[selectedPhoto.type] || selectedPhoto.type}</div>
                            </div>
                            
                            <div style={{ width: '1px', height: '20px', background: 'rgba(255,255,255,0.2)' }} />

                            {/* Uploaded By */}
                            <div style={{ textAlign: 'center' }}>
                                <div style={{ fontSize: '10px', color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Yükleyen Personel</div>
                                <div style={{ fontWeight: 600, fontSize: '13px', color: '#60a5fa' }}>{selectedPhoto.uploadedBy?.name || 'Saha Personeli / Teknisyen'}</div>
                            </div>

                            <div style={{ width: '1px', height: '20px', background: 'rgba(255,255,255,0.2)' }} />

                            {/* Upload Date */}
                            <div style={{ textAlign: 'center' }}>
                                <div style={{ fontSize: '10px', color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Yükleme Tarihi</div>
                                <div style={{ fontWeight: 600, fontSize: '13px' }}>{formatDateTime(selectedPhoto.createdAt)}</div>
                            </div>

                            <div style={{ width: '1px', height: '20px', background: 'rgba(255,255,255,0.2)' }} />

                            {/* Download Button */}
                            <button
                                className="btn btn-primary btn-sm"
                                onClick={() => handleDownload(selectedPhoto.url, `ticket-${ticket.ticketNo}-${selectedPhoto.type}.jpg`)}
                                style={{ padding: '6px 16px', fontSize: '12px', borderRadius: '16px' }}
                            >
                                📥 İndir
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {/* Operation Price Modal */}
            {showOpModal && selectedOp && (
                <div className="modal-overlay" onClick={() => setShowOpModal(false)} style={{ zIndex: 9999 }}>
                    <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '450px' }}>
                        <div className="modal-header">
                            <h3>➕ Yapılan İşlemi Fiyata Ekle</h3>
                            <button className="btn btn-ghost btn-sm" onClick={() => setShowOpModal(false)}>✕</button>
                        </div>
                        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                                Teknisyenin yaptığı <b>{OPERATION_TYPE_LABELS[selectedOp.operationType as keyof typeof OPERATION_TYPE_LABELS] || selectedOp.operationType}</b> işlemini fişin kalemleri arasına ekleyerek fiyatlandırın. Eklediğiniz bu işlem kalemi müşteri fiş çıktısında da yer alacaktır.
                            </p>
                            {opError && <div className="alert alert-danger" style={{ padding: '8px 12px', fontSize: '12px' }}>{opError}</div>}

                            <div className="form-group">
                                <label className="form-label">İşlem Kalem Başlığı</label>
                                <input
                                    type="text"
                                    className="form-input"
                                    value={opLabelInput}
                                    onChange={(e) => setOpLabelInput(e.target.value)}
                                    placeholder="Örn: Ekran Değişimi, Kart Onarımı..."
                                />
                            </div>

                            <div className="form-group">
                                <label className="form-label">İşlem Ücreti (₺)</label>
                                <input
                                    type="number"
                                    min="0"
                                    step="1"
                                    className="form-input"
                                    value={opPriceInput}
                                    onChange={(e) => setOpPriceInput(e.target.value)}
                                    placeholder="0.00"
                                    autoFocus
                                />
                            </div>
                        </div>
                        <div className="modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
                            <button className="btn btn-secondary" onClick={() => setShowOpModal(false)}>İptal</button>
                            <button className="btn btn-primary" onClick={handleAddOpPrice}>➕ Fişe ve Fiyata Ekle</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Currency Conversion Modal */}
            {showCurrencyModal && ticket && (
                <div className="modal-overlay" onClick={() => setShowCurrencyModal(false)} style={{ zIndex: 9999 }}>
                    <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '520px' }}>
                        <div className="modal-header">
                            <h3 className="modal-title">💵 Fiyat & Para Birimi Güncelle</h3>
                            <button className="btn btn-ghost btn-sm" onClick={() => setShowCurrencyModal(false)}>✕</button>
                        </div>
                        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: 0 }}>
                                Bu fişin tamir işlemlerinin para birimini ve tutarlarını güncelleyebilirsiniz. Dolar ile fiyat verilen fişleri teslimat günü TL tutarına çevirebilirsiniz.
                            </p>

                            {currencyError && (
                                <div style={{ padding: '8px 12px', background: 'var(--color-danger-bg)', color: 'var(--color-danger)', borderRadius: '6px', fontSize: '12px' }}>
                                    ⚠️ {currencyError}
                                </div>
                            )}

                            {/* Target Currency Selector (Sliding Segmented Button) */}
                            <div className="form-group" style={{ marginBottom: 0 }}>
                                <label className="form-label" style={{ marginBottom: '6px' }}>Hedef Para Birimi</label>
                                <div style={{
                                    display: 'flex',
                                    background: 'var(--bg-tertiary)',
                                    padding: '3px',
                                    borderRadius: '10px',
                                    border: '1px solid var(--border-primary)',
                                    gap: '4px'
                                }}>
                                    <button
                                        type="button"
                                        onClick={() => setTargetCurrency('TRY')}
                                        style={{
                                            flex: 1,
                                            padding: '8px 12px',
                                            borderRadius: '8px',
                                            border: 'none',
                                            cursor: 'pointer',
                                            fontSize: '13px',
                                            fontWeight: targetCurrency === 'TRY' ? 700 : 500,
                                            background: targetCurrency === 'TRY' ? 'var(--brand-primary)' : 'transparent',
                                            color: targetCurrency === 'TRY' ? '#fff' : 'var(--text-secondary)',
                                            transition: 'all 0.15s ease',
                                        }}
                                    >
                                        ₺ Türk Lirası (TRY)
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setTargetCurrency('USD')}
                                        style={{
                                            flex: 1,
                                            padding: '8px 12px',
                                            borderRadius: '8px',
                                            border: 'none',
                                            cursor: 'pointer',
                                            fontSize: '13px',
                                            fontWeight: targetCurrency === 'USD' ? 700 : 500,
                                            background: targetCurrency === 'USD' ? '#10b981' : 'transparent',
                                            color: targetCurrency === 'USD' ? '#fff' : 'var(--text-secondary)',
                                            transition: 'all 0.15s ease',
                                        }}
                                    >
                                        $ Amerikan Doları (USD)
                                    </button>
                                </div>
                            </div>

                            {/* Dolar Kuru ile Otomatik Hesaplama (Opsiyonel) */}
                            <div style={{
                                padding: '12px',
                                background: 'var(--bg-secondary)',
                                border: '1px solid var(--border-primary)',
                                borderRadius: '8px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '8px'
                            }}>
                                <label className="form-label" style={{ margin: 0, fontSize: '12px' }}>
                                    ⚡ Dolar Kuru ile Otomatik Dönüştür (Opsiyonel)
                                </label>
                                <div style={{ display: 'flex', gap: '8px' }}>
                                    <input
                                        type="text"
                                        className="form-input"
                                        placeholder="Örn: 38.50"
                                        value={usdExchangeRate}
                                        onChange={(e) => setUsdExchangeRate(e.target.value)}
                                        style={{ flex: 1, fontSize: '13px' }}
                                    />
                                    <button
                                        type="button"
                                        className="btn btn-secondary btn-sm"
                                        onClick={handleApplyExchangeRate}
                                    >
                                        Kuru Uygula
                                    </button>
                                </div>
                            </div>

                            {/* Repair Items Pricing */}
                            <div>
                                <label className="form-label" style={{ marginBottom: '8px' }}>
                                    Tamir Kalemleri ({targetCurrency === 'USD' ? '$ USD' : '₺ TL'})
                                </label>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                    {convertingItems.map((item, idx) => (
                                        <div key={idx} style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                            <div style={{ flex: 1, fontSize: '13px', fontWeight: 600 }}>
                                                {REQUEST_TYPE_LABELS[item.type as keyof typeof REQUEST_TYPE_LABELS] || item.customType || item.type || 'Tamir İşlemi'}
                                            </div>
                                            <div style={{ position: 'relative', width: '160px' }}>
                                                <input
                                                    type="text"
                                                    className="form-input"
                                                    value={item.price}
                                                    onChange={(e) => {
                                                        const raw = e.target.value.replace(/\D/g, '');
                                                        const updated = [...convertingItems];
                                                        updated[idx].price = raw ? Number(raw).toLocaleString('tr-TR') : '';
                                                        setConvertingItems(updated);
                                                    }}
                                                    placeholder="0"
                                                    style={{ paddingRight: '2rem', textAlign: 'right', fontWeight: 600 }}
                                                />
                                                <span style={{
                                                    position: 'absolute',
                                                    right: '0.8rem',
                                                    top: '50%',
                                                    transform: 'translateY(-50%)',
                                                    color: targetCurrency === 'USD' ? '#10b981' : 'var(--text-tertiary)',
                                                    fontWeight: 700
                                                }}>
                                                    {targetCurrency === 'USD' ? '$' : '₺'}
                                                </span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Total Summary */}
                            <div style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                padding: '10px 14px',
                                background: 'var(--bg-tertiary)',
                                borderRadius: '8px',
                                border: '1px solid var(--border-primary)'
                            }}>
                                <span style={{ fontWeight: 600 }}>Yeni Tamir Toplamı:</span>
                                <span style={{ fontSize: '16px', fontWeight: 800, color: targetCurrency === 'USD' ? '#10b981' : 'var(--brand-primary)' }}>
                                    {targetCurrency === 'USD' ? '$ ' : '₺ '}
                                    {convertingItems.reduce((acc, item) => acc + Number(String(item.price).replace(/\./g, '') || 0), 0).toLocaleString('tr-TR')}
                                </span>
                            </div>
                        </div>

                        <div className="modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={() => setShowCurrencyModal(false)}
                                disabled={isSavingCurrency}
                            >
                                İptal
                            </button>
                            <button
                                type="button"
                                className="btn btn-primary"
                                onClick={handleSaveCurrencyAndPrices}
                                disabled={isSavingCurrency}
                                style={{
                                    background: targetCurrency === 'USD' ? '#10b981' : undefined,
                                    borderColor: targetCurrency === 'USD' ? '#10b981' : undefined,
                                }}
                            >
                                {isSavingCurrency ? 'Kaydediliyor...' : '💾 Fiyatı ve Para Birimini Kaydet'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Hidden Offscreen Container for Receipt Image Generation */}
            <div
                style={{
                    position: 'fixed',
                    left: '-9999px',
                    top: '0px',
                    width: '794px',
                    zIndex: -9999,
                    pointerEvents: 'none',
                }}
            >
                <div ref={hiddenReceiptRef}>
                    <PrintableReceipt ticket={ticket} template={receiptTemplate} />
                </div>
            </div>
        </div>
    );
}
