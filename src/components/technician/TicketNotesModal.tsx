'use client';

import { useState, useEffect } from 'react';
import { getTicketNotes, addContactNote } from '@/actions/contact-notes';

export interface TicketNotesTarget {
    id: string;
    ticketNo: string;
    customerType: string;
    customerId?: string | null;
    repairerId?: string | null;
    customer?: { id?: string; name: string } | null;
    repairer?: { id?: string; name: string } | null;
    notes?: string | null;
    deviceCondition?: string | null;
    createdAt?: string | Date;
    serviceRecords?: { id: string; notes?: string | null; type?: string; createdAt?: string | Date }[];
}

interface TicketNotesModalProps {
    ticket: TicketNotesTarget | null;
    onClose: () => void;
    onNoteAdded?: () => void;
}

interface DisplayNote {
    id: string;
    tag: string;
    tagBg: string;
    tagColor: string;
    author: string;
    createdAt?: string | Date;
    content: string;
}

export default function TicketNotesModal({
    ticket,
    onClose,
    onNoteAdded,
}: TicketNotesModalProps) {
    const [notesList, setNotesList] = useState<DisplayNote[]>([]);
    const [loading, setLoading] = useState(false);
    const [newNote, setNewNote] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const contactId = ticket?.customerId || ticket?.customer?.id || ticket?.repairerId || ticket?.repairer?.id || '';
    const contactType: 'CUSTOMER' | 'REPAIRER' =
        ticket?.customerType === 'REPAIRER' || (!ticket?.customerId && Boolean(ticket?.repairerId || ticket?.repairer?.id))
            ? 'REPAIRER'
            : 'CUSTOMER';
    const contactName = ticket?.customer?.name || ticket?.repairer?.name || 'Müşteri';

    const buildMergedNotes = (dbNotes: any[], t: TicketNotesTarget): DisplayNote[] => {
        const merged: DisplayNote[] = [];

        dbNotes.forEach((n: any) => {
            merged.push({
                id: n.id,
                tag: `📌 Fiş Notu (#${n.ticket?.ticketNo || t.ticketNo})`,
                tagBg: 'rgba(59, 130, 246, 0.14)',
                tagColor: 'var(--brand-primary)',
                author: n.personnel?.name || 'Personel',
                createdAt: n.createdAt,
                content: n.content,
            });
        });

        if (t.notes?.trim()) {
            merged.push({
                id: 'ticket-opening-note',
                tag: '📥 Fiş Açılış Notu',
                tagBg: 'rgba(234, 179, 8, 0.16)',
                tagColor: '#d97706',
                author: 'Fiş Kaydı',
                createdAt: t.createdAt,
                content: t.notes.trim(),
            });
        }

        if (t.deviceCondition?.trim()) {
            merged.push({
                id: 'ticket-device-condition',
                tag: '🔍 Cihaz Hasar / Teslim Durumu',
                tagBg: 'rgba(249, 115, 22, 0.16)',
                tagColor: '#ea580c',
                author: 'Teslim Alma',
                createdAt: t.createdAt,
                content: t.deviceCondition.trim(),
            });
        }

        (t.serviceRecords || []).forEach((sr) => {
            if (sr.notes?.trim()) {
                merged.push({
                    id: `sr-${sr.id}`,
                    tag: '🚐 Servis Notu',
                    tagBg: 'rgba(99, 102, 241, 0.16)',
                    tagColor: '#6366f1',
                    author: 'Saha Servis',
                    createdAt: sr.createdAt,
                    content: sr.notes.trim(),
                });
            }
        });

        merged.sort((a, b) => {
            const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
            const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
            return tb - ta;
        });

        return merged;
    };

    const loadNotes = async (t: TicketNotesTarget) => {
        setLoading(true);
        setError('');
        try {
            const dbNotes = await getTicketNotes(t.id);
            setNotesList(buildMergedNotes(dbNotes, t));
        } catch (err: any) {
            setError(err?.message || 'Notlar yüklenemedi.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!ticket) return;
        setNewNote('');
        setError('');
        loadNotes(ticket);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ticket?.id]);

    const handleSaveNote = async () => {
        if (!ticket || !newNote.trim()) return;
        if (!contactId) {
            setError('Bu fişe bağlı müşteri veya tamirci kaydı bulunamadı.');
            return;
        }

        setSaving(true);
        setError('');
        try {
            await addContactNote(contactId, contactType, newNote.trim(), ticket.id);
            setNewNote('');
            await loadNotes(ticket);
            onNoteAdded?.();
        } catch (err: any) {
            setError(err?.message || 'Not kaydedilemedi.');
        } finally {
            setSaving(false);
        }
    };

    if (!ticket) return null;

    return (
        <div className="modal-overlay" onClick={onClose} style={{ zIndex: 1000 }}>
            <div
                className="modal"
                onClick={(e) => e.stopPropagation()}
                style={{
                    maxWidth: '520px',
                    width: '94vw',
                    maxHeight: '86vh',
                    display: 'flex',
                    flexDirection: 'column',
                    padding: 0,
                    overflow: 'hidden',
                }}
            >
                <div
                    className="modal-header"
                    style={{
                        padding: '12px 16px',
                        borderBottom: '1px solid var(--border-primary)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                    }}
                >
                    <div style={{ minWidth: 0 }}>
                        <h3 className="modal-title" style={{ margin: 0, fontSize: '15px', fontWeight: 700 }}>
                            📝 Fiş Notları — #{ticket.ticketNo}
                        </h3>
                        <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', marginTop: '2px' }}>
                            {contactName}
                        </div>
                    </div>
                    <button
                        type="button"
                        className="btn btn-ghost btn-icon btn-sm"
                        onClick={onClose}
                        aria-label="Kapat"
                    >
                        ✕
                    </button>
                </div>

                <div className="modal-body" style={{ flex: 1, overflowY: 'auto', padding: '14px 16px' }}>
                    {loading ? (
                        <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '13px' }}>
                            Notlar yükleniyor...
                        </div>
                    ) : notesList.length === 0 ? (
                        <div
                            style={{
                                padding: '22px 14px',
                                textAlign: 'center',
                                color: 'var(--text-tertiary)',
                                fontSize: '13px',
                                border: '1px dashed var(--border-primary)',
                                borderRadius: '8px',
                                marginBottom: '14px',
                            }}
                        >
                            Bu fiş için henüz not girilmemiş. Aşağıdan yeni not ekleyebilirsiniz.
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '14px' }}>
                            {notesList.map((n) => (
                                <div
                                    key={n.id}
                                    style={{
                                        padding: '10px 12px',
                                        borderRadius: '8px',
                                        background: 'var(--bg-tertiary)',
                                        border: '1px solid var(--border-primary)',
                                    }}
                                >
                                    <div
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: '8px',
                                            flexWrap: 'wrap',
                                            marginBottom: '6px',
                                        }}
                                    >
                                        <span
                                            style={{
                                                fontSize: '10.5px',
                                                fontWeight: 700,
                                                padding: '2px 7px',
                                                borderRadius: '4px',
                                                background: n.tagBg,
                                                color: n.tagColor,
                                            }}
                                        >
                                            {n.tag}
                                        </span>
                                        <span style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>
                                            {n.author}
                                            {n.createdAt
                                                ? ` · ${new Date(n.createdAt).toLocaleString('tr-TR', {
                                                      day: '2-digit',
                                                      month: '2-digit',
                                                      year: 'numeric',
                                                      hour: '2-digit',
                                                      minute: '2-digit',
                                                  })}`
                                                : ''}
                                        </span>
                                    </div>
                                    <div
                                        style={{
                                            fontSize: '13px',
                                            color: 'var(--text-primary)',
                                            whiteSpace: 'pre-wrap',
                                            lineHeight: 1.45,
                                        }}
                                    >
                                        {n.content}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    <div style={{ borderTop: '1px solid var(--border-primary)', paddingTop: '12px' }}>
                        <label
                            className="form-label"
                            style={{ fontSize: '12px', fontWeight: 700, marginBottom: '6px', display: 'block' }}
                        >
                            ✏️ Yeni Fiş Notu Ekle
                        </label>
                        <textarea
                            className="form-textarea"
                            rows={3}
                            placeholder="Teknisyen notu veya müşteriyle ilgili bilgi yazın..."
                            value={newNote}
                            onChange={(e) => setNewNote(e.target.value)}
                            disabled={saving}
                            style={{ fontSize: '13px' }}
                        />
                        {error && (
                            <div
                                style={{
                                    marginTop: '8px',
                                    padding: '8px 10px',
                                    borderRadius: '6px',
                                    background: 'rgba(239, 68, 68, 0.12)',
                                    color: '#ef4444',
                                    fontSize: '12px',
                                }}
                            >
                                {error}
                            </div>
                        )}
                    </div>
                </div>

                <div
                    className="modal-footer"
                    style={{
                        padding: '10px 16px',
                        borderTop: '1px solid var(--border-primary)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px',
                    }}
                >
                    <button type="button" className="btn btn-secondary btn-sm" onClick={onClose} disabled={saving}>
                        Kapat
                    </button>
                    <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={handleSaveNote}
                        disabled={saving || !newNote.trim()}
                        style={{ fontWeight: 700 }}
                    >
                        {saving ? 'Kaydediliyor...' : '💾 Notu Kaydet'}
                    </button>
                </div>
            </div>
        </div>
    );
}
