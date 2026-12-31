'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import {
    getDutyScheduleData,
    setWeeklyServiceMember,
    toggleMemberAbsentOnDate,
    addDutyException,
    deleteDutyException,
    saveDutyMember,
    deleteDutyMember,
} from '@/actions/duty-schedule';
import {
    DUTY_TASKS,
    ISO_WEEKDAY_LABELS,
    ISO_WEEKDAY_SHORT,
    addDaysStr,
    getClosingAlertStatus,
    type ComputedDutyDay,
    type DutyTaskKey,
} from '@/lib/duty-scheduler';

type DutyViewData = Awaited<ReturnType<typeof getDutyScheduleData>>;

const MONTH_LABELS_TR: Record<string, string> = {
    '01': 'Ocak',
    '02': 'Şubat',
    '03': 'Mart',
    '04': 'Nisan',
    '05': 'Mayıs',
    '06': 'Haziran',
    '07': 'Temmuz',
    '08': 'Ağustos',
    '09': 'Eylül',
    '10': 'Ekim',
    '11': 'Kasım',
    '12': 'Aralık',
};

function formatShortTrDate(dateStr: string): string {
    const [, m, d] = dateStr.split('-');
    return `${Number(d)} ${MONTH_LABELS_TR[m] || m}`;
}

function formatMonthYearTr(monthKey: string): string {
    const [y, m] = monthKey.split('-');
    return `${MONTH_LABELS_TR[m] || m} ${y}`;
}

/** Plays a pleasant, soft 3-tone chime using Web Audio API (zero external audio files needed) */
function playAlertChime() {
    if (typeof window === 'undefined') return;
    try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const notes = [587.33, 783.99, 1046.5]; // D5 -> G5 -> C6
        notes.forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = freq;
            const start = ctx.currentTime + i * 0.22;
            gain.gain.setValueAtTime(0.001, start);
            gain.gain.exponentialRampToValueAtTime(0.22, start + 0.03);
            gain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(start);
            osc.stop(start + 0.48);
        });
    } catch (err) {
        console.warn('Alert chime blocked by browser autoplay policy:', err);
    }
}

export default function DutySchedulePanel() {
    const [data, setData] = useState<DutyViewData | null>(null);
    const [selectedWeekStart, setSelectedWeekStart] = useState<string | undefined>(undefined);
    const [loading, setLoading] = useState(true);
    const [busyAction, setBusyAction] = useState(false);

    // Alert state (30 min before closing: Mon-Fri 17:30, Sat 16:30)
    const [alertInfo, setAlertInfo] = useState(() => getClosingAlertStatus(new Date(), false));
    const [soundMuted, setSoundMuted] = useState(false);
    const lastChimeTimestampRef = useRef<number>(0);

    // Management Modal State
    const [showModal, setShowModal] = useState(false);
    const [modalTab, setModalTab] = useState<'EXCEPTIONS' | 'TEAM'>('EXCEPTIONS');

    // Add Exception Form
    const [excType, setExcType] = useState<'ANNUAL_LEAVE' | 'ABSENT' | 'HOLIDAY'>('ANNUAL_LEAVE');
    const [excMemberId, setExcMemberId] = useState('');
    const [excStartDate, setExcStartDate] = useState('');
    const [excEndDate, setExcEndDate] = useState('');
    const [excNote, setExcNote] = useState('');
    const [modalError, setModalError] = useState('');

    // Add Member Form
    const [newMemberName, setNewMemberName] = useState('');
    const [newMemberOffDays, setNewMemberOffDays] = useState<number[]>([]);

    const loadSchedule = useCallback(async (weekOverride?: string) => {
        try {
            const targetWeek = weekOverride !== undefined ? weekOverride : selectedWeekStart;
            const res = await getDutyScheduleData(targetWeek);
            setData(res);
            if (!excStartDate && res.todayStr) {
                setExcStartDate(res.todayStr);
                setExcEndDate(res.todayStr);
            }
            if (!excMemberId && res.members.length > 0) {
                setExcMemberId(res.members[0].id);
            }
        } catch (err) {
            console.error('Duty schedule load error:', err);
        } finally {
            setLoading(false);
        }
    }, [selectedWeekStart, excStartDate, excMemberId]);

    // Initial load + sync every 30s (so TV updates automatically if someone edits from another screen)
    useEffect(() => {
        loadSchedule();
        const interval = setInterval(() => loadSchedule(), 30000);
        return () => clearInterval(interval);
    }, [loadSchedule]);

    // Load mute preference
    useEffect(() => {
        try {
            if (localStorage.getItem('tv_duty_sound_muted') === 'true') {
                setSoundMuted(true);
            }
        } catch {}
    }, []);

    // Live 30-min closing alert ticker (every 5s) + periodic chime every 5 min while active
    useEffect(() => {
        const tick = () => {
            const isTodayHoliday = Boolean(data?.todayDay?.isHoliday);
            const next = getClosingAlertStatus(new Date(), isTodayHoliday);
            setAlertInfo(next);

            if (next.isAlertWindow && !soundMuted) {
                const nowMs = Date.now();
                if (nowMs - lastChimeTimestampRef.current >= 5 * 60 * 1000) {
                    lastChimeTimestampRef.current = nowMs;
                    playAlertChime();
                }
            }
        };
        tick();
        const timer = setInterval(tick, 5000);
        return () => clearInterval(timer);
    }, [data?.todayDay?.isHoliday, soundMuted]);

    const toggleMute = () => {
        const next = !soundMuted;
        setSoundMuted(next);
        try {
            localStorage.setItem('tv_duty_sound_muted', String(next));
        } catch {}
    };

    const handleWeekShift = (deltaDays: number) => {
        if (!data) return;
        const nextWeek = addDaysStr(data.selectedWeekStart, deltaDays);
        setSelectedWeekStart(nextWeek);
        loadSchedule(nextWeek);
    };

    const handleJumpToday = () => {
        if (!data) return;
        setSelectedWeekStart(data.currentWeekStart);
        loadSchedule(data.currentWeekStart);
    };

    const handleServiceChange = async (memberId: string) => {
        if (!data) return;
        setBusyAction(true);
        try {
            await setWeeklyServiceMember(data.selectedWeekStart, memberId || null);
            await loadSchedule(data.selectedWeekStart);
        } catch (err: any) {
            alert(err?.message || 'Servis görevlisi güncellenemedi.');
        } finally {
            setBusyAction(false);
        }
    };

    const handleToggleAbsent = async (memberId: string, dateStr: string) => {
        setBusyAction(true);
        try {
            await toggleMemberAbsentOnDate(memberId, dateStr);
            await loadSchedule();
        } catch (err: any) {
            alert(err?.message || 'Devamsızlık güncellenemedi.');
        } finally {
            setBusyAction(false);
        }
    };

    const handleCreateException = async (e: React.FormEvent) => {
        e.preventDefault();
        setModalError('');
        setBusyAction(true);
        try {
            await addDutyException({
                type: excType,
                memberId: excType === 'HOLIDAY' ? null : excMemberId,
                startDate: excStartDate,
                endDate: excEndDate || excStartDate,
                note: excNote,
            });
            setExcNote('');
            await loadSchedule();
        } catch (err: any) {
            setModalError(err?.message || 'Kayıt eklenemedi.');
        } finally {
            setBusyAction(false);
        }
    };

    const handleRemoveException = async (id: string) => {
        setBusyAction(true);
        try {
            await deleteDutyException(id);
            await loadSchedule();
        } catch (err: any) {
            alert(err?.message || 'Silinemedi.');
        } finally {
            setBusyAction(false);
        }
    };

    const handleToggleMemberWeeklyOff = async (member: DutyViewData['members'][0], dayNum: number) => {
        setBusyAction(true);
        try {
            const exists = member.weeklyOffDays.includes(dayNum);
            const nextDays = exists
                ? member.weeklyOffDays.filter((d) => d !== dayNum)
                : [...member.weeklyOffDays, dayNum];
            await saveDutyMember({
                id: member.id,
                name: member.name,
                weeklyOffDays: nextDays,
                isActive: member.isActive,
            });
            await loadSchedule();
        } catch (err: any) {
            alert(err?.message || 'Güncellenemedi.');
        } finally {
            setBusyAction(false);
        }
    };

    const handleAddMember = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newMemberName.trim()) return;
        setModalError('');
        setBusyAction(true);
        try {
            await saveDutyMember({
                name: newMemberName,
                weeklyOffDays: newMemberOffDays,
                isActive: true,
            });
            setNewMemberName('');
            setNewMemberOffDays([]);
            await loadSchedule();
        } catch (err: any) {
            setModalError(err?.message || 'Kişi eklenemedi.');
        } finally {
            setBusyAction(false);
        }
    };

    const handleDeleteMember = async (id: string, name: string) => {
        if (!confirm(`"${name}" kişisini nöbet listesinden silmek istediğinize emin misiniz?`)) return;
        setBusyAction(true);
        try {
            await deleteDutyMember(id);
            await loadSchedule();
        } catch (err: any) {
            alert(err?.message || 'Silinemedi.');
        } finally {
            setBusyAction(false);
        }
    };

    if (loading || !data) {
        return (
            <div style={{
                marginTop: '16px',
                background: '#1e293b',
                border: '1px solid #334155',
                borderRadius: '12px',
                padding: '18px',
                color: '#94a3b8',
                fontSize: '13px',
                textAlign: 'center',
            }}>
                Servis & Temizlik Nöbet Takvimi yükleniyor...
            </div>
        );
    }

    const activeMembers = data.members.filter((m) => m.isActive);
    const selectedServiceMember = activeMembers.find((m) => m.id === data.selectedWeekServiceMemberId);
    const todayDay = data.todayDay;
    const isViewingCurrentWeek = data.selectedWeekStart === data.currentWeekStart;

    const renderTaskChip = (taskKey: DutyTaskKey, memberName: string, compact = false) => {
        const meta = DUTY_TASKS[taskKey];
        return (
            <div
                key={`${taskKey}-${memberName}`}
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '6px',
                    padding: compact ? '4px 7px' : '6px 10px',
                    borderRadius: '7px',
                    background: meta.bg,
                    border: `1px solid ${meta.border}`,
                    fontSize: compact ? '11px' : '12.5px',
                }}
            >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: meta.color, fontWeight: 700, whiteSpace: 'nowrap' }}>
                    <span>{meta.icon}</span>
                    <span>{meta.label}</span>
                    {meta.weight > 1 && (
                        <span style={{ fontSize: '9.5px', padding: '0 4px', borderRadius: '4px', background: 'rgba(244, 114, 182, 0.25)', color: '#fbcfe8' }}>
                            x{meta.weight}
                        </span>
                    )}
                </span>
                <span style={{ color: '#ffffff', fontWeight: 800, whiteSpace: 'nowrap' }}>{memberName}</span>
            </div>
        );
    };

    return (
        <section style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '12px', width: '100%' }}>
            {/* ─── 30-MIN CLOSING ALERT BANNER (Mon–Fri 17:30–18:00, Sat 16:30–17:00) ─── */}
            {alertInfo.isAlertWindow && todayDay && todayDay.assignments.length > 0 && (
                <div
                    style={{
                        background: 'linear-gradient(90deg, rgba(245, 158, 11, 0.22), rgba(239, 68, 68, 0.22))',
                        border: '2px solid #f59e0b',
                        borderRadius: '12px',
                        padding: '14px 18px',
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px',
                        boxShadow: '0 0 24px rgba(245, 158, 11, 0.28)',
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '26px' }}>🔔</span>
                        <div>
                            <div style={{ fontSize: '16px', fontWeight: 900, color: '#fde047', letterSpacing: '0.3px' }}>
                                TEMİZLİK ZAMANI! Kapanışa {alertInfo.minutesLeft} dakika kaldı ({alertInfo.closingLabel})
                            </div>
                            <div style={{ fontSize: '12px', color: '#fef3c7', marginTop: '2px' }}>
                                Bugünkü görevliler kapanış öncesi temizliği tamamlamalıdır:
                            </div>
                        </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        {todayDay.assignments.map((a) => renderTaskChip(a.task, a.memberName, false))}
                        <button
                            type="button"
                            onClick={toggleMute}
                            style={{
                                background: soundMuted ? 'rgba(148, 163, 184, 0.2)' : 'rgba(245, 158, 11, 0.25)',
                                color: '#ffffff',
                                border: '1px solid rgba(255,255,255,0.35)',
                                borderRadius: '8px',
                                padding: '7px 12px',
                                cursor: 'pointer',
                                fontSize: '12px',
                                fontWeight: 700,
                            }}
                        >
                            {soundMuted ? '🔇 Sesi Aç' : '🔊 Sesi Sustur'}
                        </button>
                    </div>
                </div>
            )}

            {/* ─── MAIN DUTY CONTAINER ─── */}
            <div
                style={{
                    background: '#1e293b',
                    borderRadius: '12px',
                    border: '1px solid #334155',
                    overflow: 'hidden',
                    boxShadow: '0 4px 14px rgba(0,0,0,0.2)',
                }}
            >
                {/* Header Bar */}
                <div
                    style={{
                        padding: '10px 16px',
                        background: '#243147',
                        borderBottom: '1px solid #334155',
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: '#ffffff', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span>🧹</span> Haftalık Servis & Temizlik Nöbet Takvimi
                        </h2>
                        <span
                            style={{
                                fontSize: '11px',
                                color: '#94a3b8',
                                background: '#0f172a',
                                border: '1px solid #334155',
                                padding: '2px 8px',
                                borderRadius: '6px',
                                fontWeight: 600,
                            }}
                        >
                            ⏰ {alertInfo.workingHoursLabel}
                        </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <button
                            type="button"
                            onClick={() => handleWeekShift(-7)}
                            disabled={busyAction}
                            style={{
                                background: '#0f172a',
                                color: '#e2e8f0',
                                border: '1px solid #475569',
                                borderRadius: '7px',
                                padding: '5px 10px',
                                fontSize: '11.5px',
                                fontWeight: 700,
                                cursor: 'pointer',
                            }}
                        >
                            ◀ Önceki
                        </button>
                        <span
                            style={{
                                fontSize: '12px',
                                fontWeight: 700,
                                color: '#38bdf8',
                                padding: '4px 10px',
                                background: '#0f172a',
                                borderRadius: '7px',
                                border: '1px solid #334155',
                                whiteSpace: 'nowrap',
                            }}
                        >
                            {formatShortTrDate(data.selectedWeekStart)} – {formatShortTrDate(data.selectedWeekEnd)}
                        </span>
                        {!isViewingCurrentWeek && (
                            <button
                                type="button"
                                onClick={handleJumpToday}
                                disabled={busyAction}
                                style={{
                                    background: 'rgba(56, 189, 248, 0.2)',
                                    color: '#7dd3fc',
                                    border: '1px solid rgba(56, 189, 248, 0.45)',
                                    borderRadius: '7px',
                                    padding: '5px 10px',
                                    fontSize: '11.5px',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                }}
                            >
                                Bugün
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => handleWeekShift(7)}
                            disabled={busyAction}
                            style={{
                                background: '#0f172a',
                                color: '#e2e8f0',
                                border: '1px solid #475569',
                                borderRadius: '7px',
                                padding: '5px 10px',
                                fontSize: '11.5px',
                                fontWeight: 700,
                                cursor: 'pointer',
                            }}
                        >
                            Sonraki ▶
                        </button>

                        <button
                            type="button"
                            onClick={toggleMute}
                            title={soundMuted ? 'Uyarı Sesi Kapalı' : 'Uyarı Sesi Açık (Kapanıştan 30 dk önce)'}
                            style={{
                                background: '#0f172a',
                                color: soundMuted ? '#64748b' : '#fde047',
                                border: '1px solid #475569',
                                borderRadius: '7px',
                                padding: '5px 9px',
                                fontSize: '12px',
                                cursor: 'pointer',
                            }}
                        >
                            {soundMuted ? '🔇' : '🔔'}
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                setModalError('');
                                setShowModal(true);
                            }}
                            style={{
                                background: 'rgba(99, 102, 241, 0.25)',
                                color: '#c7d2fe',
                                border: '1px solid rgba(99, 102, 241, 0.5)',
                                borderRadius: '7px',
                                padding: '5px 11px',
                                fontSize: '11.5px',
                                fontWeight: 700,
                                cursor: 'pointer',
                            }}
                        >
                            ⚙️ İzin / Tatil / Ekip
                        </button>
                    </div>
                </div>

                {/* Top 3 Summary Cards: Weekly Service | Today's Duties & Quick Absence | Fairness Ledger */}
                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                        gap: '12px',
                        padding: '12px 14px',
                        borderBottom: '1px solid #334155',
                        background: '#172234',
                    }}
                >
                    {/* 1. Weekly Service Picker Card */}
                    <div
                        style={{
                            background: '#0f172a',
                            border: '1px solid rgba(56, 189, 248, 0.35)',
                            borderRadius: '10px',
                            padding: '12px 14px',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            gap: '10px',
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                            <span style={{ fontSize: '11px', fontWeight: 800, color: '#38bdf8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                🚐 {isViewingCurrentWeek ? 'Bu Hafta Serviste' : 'Seçili Hafta Serviste'}
                            </span>
                            <span style={{ fontSize: '10px', color: '#94a3b8' }}>Sadece Çöp / Mutfak</span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                            <div style={{ fontSize: '24px', fontWeight: 900, color: selectedServiceMember ? '#ffffff' : '#64748b' }}>
                                {selectedServiceMember ? `🚐 ${selectedServiceMember.name}` : 'Seçilmedi'}
                            </div>
                            <select
                                value={data.selectedWeekServiceMemberId || ''}
                                onChange={(e) => handleServiceChange(e.target.value)}
                                disabled={busyAction}
                                style={{
                                    background: '#1e293b',
                                    color: '#f8fafc',
                                    border: '1px solid #475569',
                                    borderRadius: '7px',
                                    padding: '6px 10px',
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                }}
                            >
                                <option value="">— Seçilmedi —</option>
                                {activeMembers.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div style={{ fontSize: '11px', color: '#94a3b8', lineHeight: 1.35 }}>
                            Seçilen kişi hafta boyunca ekranda görünür; temizlikte yalnızca <strong>Çöp</strong> veya <strong>Mutfak</strong> alır.
                        </div>
                    </div>

                    {/* 2. Today's Duties + Quick "Gelmedi" Toggle */}
                    <div
                        style={{
                            background: '#0f172a',
                            border: '1px solid rgba(52, 211, 153, 0.35)',
                            borderRadius: '10px',
                            padding: '12px 14px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '8px',
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                            <span style={{ fontSize: '11px', fontWeight: 800, color: '#34d399', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                🧹 Bugünün Görevleri ({formatShortTrDate(data.todayStr)} · {todayDay ? ISO_WEEKDAY_LABELS[todayDay.isoWeekday] : ''})
                            </span>
                            {todayDay?.isToiletDay && todayDay.isWorkday && (
                                <span style={{ fontSize: '10px', fontWeight: 800, color: '#f472b6', background: 'rgba(244,114,182,0.16)', padding: '1px 6px', borderRadius: '4px' }}>
                                    🚽 Tuvalet Günü
                                </span>
                            )}
                        </div>

                        {!todayDay || !todayDay.isWorkday ? (
                            <div style={{ fontSize: '13px', color: '#94a3b8', padding: '10px 0', fontWeight: 600 }}>
                                {todayDay?.isHoliday ? `🎉 Resmi Tatil (${todayDay.holidayNote || 'Kapalı'})` : '☀️ Pazar — Dükkan Kapalı'}
                            </div>
                        ) : (
                            <>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                                    {todayDay.assignments.map((a) => renderTaskChip(a.task, a.memberName, true))}
                                </div>
                                {/* Quick Absence Toggle for Today */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap', paddingTop: '4px', borderTop: '1px dashed #334155' }}>
                                    <span style={{ fontSize: '10.5px', color: '#94a3b8', fontWeight: 700 }}>Yoklama:</span>
                                    {todayDay.memberStatuses.map((ms) => {
                                        const canQuickToggle = ms.status === 'AVAILABLE' || ms.status === 'ABSENT';
                                        const isAbsent = ms.status === 'ABSENT';
                                        const isOff = ms.status === 'WEEKLY_OFF' || ms.status === 'ANNUAL_LEAVE';
                                        return (
                                            <button
                                                key={ms.memberId}
                                                type="button"
                                                disabled={!canQuickToggle || busyAction}
                                                onClick={() => canQuickToggle && handleToggleAbsent(ms.memberId, todayDay.date)}
                                                title={
                                                    isAbsent
                                                        ? 'Geldi olarak geri al'
                                                        : ms.status === 'AVAILABLE'
                                                            ? 'Bugün GELMEDİ olarak işaretle (takvimi yeniden hesaplar)'
                                                            : ms.status === 'ANNUAL_LEAVE'
                                                                ? 'Yıllık İzinde'
                                                                : 'Haftalık Sabit İzin Günü'
                                                }
                                                style={{
                                                    fontSize: '10.5px',
                                                    fontWeight: 700,
                                                    padding: '2px 7px',
                                                    borderRadius: '5px',
                                                    cursor: canQuickToggle ? 'pointer' : 'not-allowed',
                                                    border: isAbsent
                                                        ? '1px solid rgba(239, 68, 68, 0.55)'
                                                        : isOff
                                                            ? '1px solid #334155'
                                                            : '1px solid rgba(52, 211, 153, 0.4)',
                                                    background: isAbsent
                                                        ? 'rgba(239, 68, 68, 0.2)'
                                                        : isOff
                                                            ? '#1e293b'
                                                            : 'rgba(52, 211, 153, 0.14)',
                                                    color: isAbsent ? '#fca5a5' : isOff ? '#64748b' : '#6ee7b7',
                                                }}
                                            >
                                                {isAbsent ? '❌' : ms.status === 'ANNUAL_LEAVE' ? '🏖️' : ms.status === 'WEEKLY_OFF' ? '📅' : '✅'}{' '}
                                                {ms.memberName}
                                                {isAbsent ? ' (Gelmedi)' : ms.status === 'WEEKLY_OFF' ? ' (İzinli)' : ms.status === 'ANNUAL_LEAVE' ? ' (Y.İzin)' : ''}
                                            </button>
                                        );
                                    })}
                                </div>
                            </>
                        )}
                    </div>

                    {/* 3. Monthly & Carry-Over Fairness Balance Card */}
                    <div
                        style={{
                            background: '#0f172a',
                            border: '1px solid rgba(167, 139, 250, 0.35)',
                            borderRadius: '10px',
                            padding: '12px 14px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '8px',
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                            <span style={{ fontSize: '11px', fontWeight: 800, color: '#c4b5fd', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                ⚖️ Puan Dengesi ({formatMonthYearTr(data.selectedMonthKey)})
                            </span>
                            <span style={{ fontSize: '10px', color: '#94a3b8' }}>Tuvalet x2 · Diğer x1</span>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                            {data.balances.map((b) => (
                                <div
                                    key={b.memberId}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        padding: '5px 8px',
                                        borderRadius: '6px',
                                        background: '#1e293b',
                                        border: '1px solid #334155',
                                        fontSize: '12px',
                                    }}
                                >
                                    <span style={{ fontWeight: 700, color: '#ffffff' }}>👤 {b.memberName}</span>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <span style={{ fontSize: '11px', color: '#f472b6', fontWeight: 700 }} title="Bu ayki tuvalet görevi sayısı">
                                            🚽 {b.toiletCountMonth}
                                        </span>
                                        <span
                                            style={{
                                                fontSize: '11.5px',
                                                fontWeight: 800,
                                                color: '#38bdf8',
                                                background: '#0f172a',
                                                padding: '1px 7px',
                                                borderRadius: '5px',
                                                border: '1px solid #334155',
                                            }}
                                            title="Bu ayki toplam çarpan puanı"
                                        >
                                            {b.monthPoints}p
                                        </span>
                                        <span
                                            style={{
                                                fontSize: '10.5px',
                                                fontWeight: 700,
                                                color: b.carryOverDiff === 0 ? '#34d399' : b.carryOverDiff > 0 ? '#fbbf24' : '#38bdf8',
                                                minWidth: '34px',
                                                textAlign: 'right',
                                            }}
                                            title="Genel devreden denge farkı (sonraki ay otomatik eşitlenir)"
                                        >
                                            {b.carryOverDiff === 0 ? '±0' : b.carryOverDiff > 0 ? `+${b.carryOverDiff}` : `${b.carryOverDiff}`}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* ─── CONTINUOUS 6-DAY WEEKLY CALENDAR GRID (Pzt - Cmt) ─── */}
                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
                        gap: '10px',
                        padding: '12px 14px',
                    }}
                >
                    {data.weekDays.map((day: ComputedDutyDay) => {
                        const isToday = day.date === data.todayStr;
                        return (
                            <div
                                key={day.date}
                                style={{
                                    background: isToday ? 'rgba(56, 189, 248, 0.08)' : '#0f172a',
                                    border: isToday ? '2px solid #38bdf8' : '1px solid #334155',
                                    borderRadius: '10px',
                                    padding: '10px',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'space-between',
                                    gap: '8px',
                                }}
                            >
                                {/* Day Header */}
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px', paddingBottom: '6px', borderBottom: '1px solid #334155' }}>
                                    <div>
                                        <div style={{ fontSize: '12.5px', fontWeight: 800, color: isToday ? '#38bdf8' : '#ffffff' }}>
                                            {ISO_WEEKDAY_LABELS[day.isoWeekday]}
                                        </div>
                                        <div style={{ fontSize: '10.5px', color: '#94a3b8' }}>
                                            {formatShortTrDate(day.date)} {day.isoWeekday === 6 ? '· 17:00' : '· 18:00'}
                                        </div>
                                    </div>
                                    {isToday && (
                                        <span style={{ fontSize: '9.5px', fontWeight: 800, padding: '2px 6px', borderRadius: '4px', background: '#38bdf8', color: '#0f172a' }}>
                                            BUGÜN
                                        </span>
                                    )}
                                </div>

                                {/* Duties */}
                                {day.isHoliday ? (
                                    <div style={{ padding: '16px 6px', textAlign: 'center', color: '#fbbf24', fontSize: '12px', fontWeight: 700 }}>
                                        🎉 Resmi Tatil
                                        {day.holidayNote && (
                                            <div style={{ fontSize: '10.5px', color: '#94a3b8', marginTop: '3px', fontWeight: 500 }}>
                                                {day.holidayNote}
                                            </div>
                                        )}
                                    </div>
                                ) : day.assignments.length === 0 ? (
                                    <div style={{ padding: '16px 6px', textAlign: 'center', color: '#64748b', fontSize: '11.5px' }}>
                                        Mevcut personel yok
                                    </div>
                                ) : (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                        {day.assignments.map((a) => renderTaskChip(a.task, a.memberName, true))}
                                    </div>
                                )}

                                {/* Attendance / Quick Absence Row per Day */}
                                {!day.isHoliday && (
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', paddingTop: '6px', borderTop: '1px dashed #334155' }}>
                                        {day.memberStatuses.map((ms) => {
                                            const canToggle = ms.status === 'AVAILABLE' || ms.status === 'ABSENT';
                                            const isAbsent = ms.status === 'ABSENT';
                                            const isWeeklyOff = ms.status === 'WEEKLY_OFF';
                                            const isAnnual = ms.status === 'ANNUAL_LEAVE';
                                            return (
                                                <button
                                                    key={ms.memberId}
                                                    type="button"
                                                    disabled={!canToggle || busyAction}
                                                    onClick={() => canToggle && handleToggleAbsent(ms.memberId, day.date)}
                                                    title={
                                                        isAbsent
                                                            ? `${ms.memberName}: Gelmedi — tıklayınca geri alınır`
                                                            : ms.status === 'AVAILABLE'
                                                                ? `${ms.memberName}: Mevcut — tıklayınca GELMEDİ işaretlenir ve takvim revize edilir`
                                                                : isAnnual
                                                                    ? `${ms.memberName}: Yıllık İzin`
                                                                    : `${ms.memberName}: Sabit Haftalık İzin`
                                                    }
                                                    style={{
                                                        fontSize: '10px',
                                                        fontWeight: 700,
                                                        padding: '2px 5px',
                                                        borderRadius: '4px',
                                                        cursor: canToggle ? 'pointer' : 'default',
                                                        border: isAbsent
                                                            ? '1px solid rgba(239, 68, 68, 0.5)'
                                                            : isAnnual
                                                                ? '1px solid rgba(245, 158, 11, 0.45)'
                                                                : isWeeklyOff
                                                                    ? '1px solid #334155'
                                                                    : '1px solid rgba(52, 211, 153, 0.3)',
                                                        background: isAbsent
                                                            ? 'rgba(239, 68, 68, 0.2)'
                                                            : isAnnual
                                                                ? 'rgba(245, 158, 11, 0.16)'
                                                                : isWeeklyOff
                                                                    ? '#1e293b'
                                                                    : 'rgba(52, 211, 153, 0.1)',
                                                        color: isAbsent
                                                            ? '#fca5a5'
                                                            : isAnnual
                                                                ? '#fde047'
                                                                : isWeeklyOff
                                                                    ? '#64748b'
                                                                    : '#cbd5e1',
                                                        textDecoration: isAbsent || isWeeklyOff || isAnnual ? 'line-through' : 'none',
                                                    }}
                                                >
                                                    {ms.isOnService && ms.status === 'AVAILABLE' ? '🚐 ' : ''}
                                                    {ms.memberName}
                                                    {isAbsent ? ' (Yok)' : isAnnual ? ' (İzin)' : ''}
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* ─── MANAGEMENT MODAL (Annual Leave, Holidays, Team & Weekly Off Days) ─── */}
            {showModal && (
                <div
                    onClick={() => !busyAction && setShowModal(false)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(0, 0, 0, 0.72)',
                        backdropFilter: 'blur(4px)',
                        zIndex: 9999,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '16px',
                    }}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            width: '100%',
                            maxWidth: '680px',
                            maxHeight: '90vh',
                            overflowY: 'auto',
                            background: '#1e293b',
                            border: '1px solid #475569',
                            borderRadius: '14px',
                            color: '#f8fafc',
                            boxShadow: '0 20px 50px rgba(0, 0, 0, 0.5)',
                        }}
                    >
                        <div style={{ padding: '14px 18px', borderBottom: '1px solid #334155', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 800 }}>⚙️ Nöbet, İzin & Tatil Yönetimi</h3>
                                <p style={{ margin: '2px 0 0', fontSize: '11.5px', color: '#94a3b8' }}>
                                    Yapılan her değişiklik takvimi ve puan dağılımını anında yeniden hesaplar
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowModal(false)}
                                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '18px', cursor: 'pointer' }}
                            >
                                ✕
                            </button>
                        </div>

                        {/* Tabs */}
                        <div style={{ display: 'flex', gap: '8px', padding: '12px 18px 0', borderBottom: '1px solid #334155' }}>
                            <button
                                type="button"
                                onClick={() => setModalTab('EXCEPTIONS')}
                                style={{
                                    padding: '8px 14px',
                                    background: 'none',
                                    border: 'none',
                                    borderBottom: modalTab === 'EXCEPTIONS' ? '2px solid #38bdf8' : '2px solid transparent',
                                    color: modalTab === 'EXCEPTIONS' ? '#38bdf8' : '#94a3b8',
                                    fontWeight: 700,
                                    fontSize: '13px',
                                    cursor: 'pointer',
                                }}
                            >
                                🏖️ Yıllık İzin / Tatil / Devamsızlık
                            </button>
                            <button
                                type="button"
                                onClick={() => setModalTab('TEAM')}
                                style={{
                                    padding: '8px 14px',
                                    background: 'none',
                                    border: 'none',
                                    borderBottom: modalTab === 'TEAM' ? '2px solid #38bdf8' : '2px solid transparent',
                                    color: modalTab === 'TEAM' ? '#38bdf8' : '#94a3b8',
                                    fontWeight: 700,
                                    fontSize: '13px',
                                    cursor: 'pointer',
                                }}
                            >
                                👥 Ekip & Sabit İzin Günleri
                            </button>
                        </div>

                        <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                            {modalError && (
                                <div style={{ padding: '8px 12px', borderRadius: '8px', background: 'rgba(239, 68, 68, 0.2)', border: '1px solid rgba(239, 68, 68, 0.45)', color: '#fca5a5', fontSize: '12.5px' }}>
                                    {modalError}
                                </div>
                            )}

                            {modalTab === 'EXCEPTIONS' ? (
                                <>
                                    <form
                                        onSubmit={handleCreateException}
                                        style={{
                                            background: '#0f172a',
                                            border: '1px solid #334155',
                                            borderRadius: '10px',
                                            padding: '12px',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            gap: '10px',
                                        }}
                                    >
                                        <div style={{ fontSize: '12px', fontWeight: 700, color: '#cbd5e1' }}>
                                            ➕ Yeni İzin, Devamsızlık veya Resmi Tatil Ekle
                                        </div>

                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '8px' }}>
                                            <div>
                                                <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px' }}>Kayıt Türü</label>
                                                <select
                                                    value={excType}
                                                    onChange={(e) => setExcType(e.target.value as any)}
                                                    style={{ width: '100%', padding: '7px 8px', borderRadius: '6px', background: '#1e293b', color: '#fff', border: '1px solid #475569', fontSize: '12.5px' }}
                                                >
                                                    <option value="ANNUAL_LEAVE">🏖️ Yıllık İzin</option>
                                                    <option value="ABSENT">❌ Gelmedi (Manuel)</option>
                                                    <option value="HOLIDAY">🎉 Resmi Tatil / Kapalı</option>
                                                </select>
                                            </div>

                                            {excType !== 'HOLIDAY' && (
                                                <div>
                                                    <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px' }}>Kişi</label>
                                                    <select
                                                        value={excMemberId}
                                                        onChange={(e) => setExcMemberId(e.target.value)}
                                                        style={{ width: '100%', padding: '7px 8px', borderRadius: '6px', background: '#1e293b', color: '#fff', border: '1px solid #475569', fontSize: '12.5px' }}
                                                    >
                                                        {activeMembers.map((m) => (
                                                            <option key={m.id} value={m.id}>{m.name}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                            )}

                                            <div>
                                                <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px' }}>Başlangıç Tarihi</label>
                                                <input
                                                    type="date"
                                                    required
                                                    value={excStartDate}
                                                    onChange={(e) => {
                                                        setExcStartDate(e.target.value);
                                                        if (!excEndDate || excEndDate < e.target.value) {
                                                            setExcEndDate(e.target.value);
                                                        }
                                                    }}
                                                    style={{ width: '100%', padding: '6px 8px', borderRadius: '6px', background: '#1e293b', color: '#fff', border: '1px solid #475569', fontSize: '12.5px' }}
                                                />
                                            </div>

                                            <div>
                                                <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px' }}>Bitiş Tarihi</label>
                                                <input
                                                    type="date"
                                                    required
                                                    value={excEndDate}
                                                    min={excStartDate}
                                                    onChange={(e) => setExcEndDate(e.target.value)}
                                                    style={{ width: '100%', padding: '6px 8px', borderRadius: '6px', background: '#1e293b', color: '#fff', border: '1px solid #475569', fontSize: '12.5px' }}
                                                />
                                            </div>
                                        </div>

                                        <div style={{ display: 'flex', gap: '8px' }}>
                                            <input
                                                type="text"
                                                placeholder="Açıklama (Örn: Ramazan Bayramı, Raporlu, Yıllık İzin...)"
                                                value={excNote}
                                                onChange={(e) => setExcNote(e.target.value)}
                                                style={{ flex: 1, padding: '7px 10px', borderRadius: '6px', background: '#1e293b', color: '#fff', border: '1px solid #475569', fontSize: '12.5px' }}
                                            />
                                            <button
                                                type="submit"
                                                disabled={busyAction}
                                                style={{
                                                    padding: '7px 16px',
                                                    borderRadius: '6px',
                                                    border: 'none',
                                                    background: '#0ea5e9',
                                                    color: '#ffffff',
                                                    fontWeight: 700,
                                                    fontSize: '12.5px',
                                                    cursor: 'pointer',
                                                    whiteSpace: 'nowrap',
                                                }}
                                            >
                                                💾 Ekle & Hesapla
                                            </button>
                                        </div>
                                    </form>

                                    {/* Existing Exceptions List */}
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                        <div style={{ fontSize: '12px', fontWeight: 700, color: '#94a3b8' }}>
                                            Kayıtlı İzinler & Tatiller ({data.exceptions.length})
                                        </div>
                                        {data.exceptions.length === 0 ? (
                                            <div style={{ padding: '14px', textAlign: 'center', color: '#64748b', fontSize: '12px', background: '#0f172a', borderRadius: '8px' }}>
                                                Henüz eklenmiş izin, devamsızlık veya tatil kaydı yok.
                                            </div>
                                        ) : (
                                            data.exceptions.map((e) => (
                                                <div
                                                    key={e.id}
                                                    style={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'space-between',
                                                        gap: '8px',
                                                        padding: '8px 10px',
                                                        borderRadius: '8px',
                                                        background: '#0f172a',
                                                        border: '1px solid #334155',
                                                        fontSize: '12px',
                                                    }}
                                                >
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                                        <span style={{ fontWeight: 800, color: e.type === 'HOLIDAY' ? '#fbbf24' : e.type === 'ANNUAL_LEAVE' ? '#38bdf8' : '#fca5a5' }}>
                                                            {e.type === 'HOLIDAY' ? '🎉 Resmi Tatil' : e.type === 'ANNUAL_LEAVE' ? '🏖️ Yıllık İzin' : '❌ Gelmedi'}
                                                        </span>
                                                        {e.memberName && <span style={{ fontWeight: 700, color: '#ffffff' }}>· {e.memberName}</span>}
                                                        <span style={{ color: '#cbd5e1', fontFamily: 'monospace', fontSize: '11.5px' }}>
                                                            {e.startDate === e.endDate ? e.startDate : `${e.startDate} → ${e.endDate}`}
                                                        </span>
                                                        {e.note && <span style={{ color: '#94a3b8' }}>({e.note})</span>}
                                                    </div>
                                                    <button
                                                        type="button"
                                                        disabled={busyAction}
                                                        onClick={() => handleRemoveException(e.id)}
                                                        style={{
                                                            background: 'rgba(239, 68, 68, 0.15)',
                                                            color: '#fca5a5',
                                                            border: '1px solid rgba(239, 68, 68, 0.35)',
                                                            borderRadius: '6px',
                                                            padding: '3px 8px',
                                                            fontSize: '11px',
                                                            fontWeight: 700,
                                                            cursor: 'pointer',
                                                        }}
                                                    >
                                                        🗑️ Sil
                                                    </button>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </>
                            ) : (
                                <>
                                    {/* Team Members & Weekly Off Days */}
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                        {data.members.map((m) => (
                                            <div
                                                key={m.id}
                                                style={{
                                                    padding: '10px 12px',
                                                    borderRadius: '8px',
                                                    background: '#0f172a',
                                                    border: '1px solid #334155',
                                                    display: 'flex',
                                                    flexWrap: 'wrap',
                                                    alignItems: 'center',
                                                    justifyContent: 'space-between',
                                                    gap: '10px',
                                                }}
                                            >
                                                <div style={{ fontWeight: 800, fontSize: '13.5px', minWidth: '90px' }}>👤 {m.name}</div>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                                                    <span style={{ fontSize: '11px', color: '#94a3b8', marginRight: '2px' }}>Yok Olduğu Günler:</span>
                                                    {[1, 2, 3, 4, 5, 6].map((dayNum) => {
                                                        const isOff = m.weeklyOffDays.includes(dayNum);
                                                        return (
                                                            <button
                                                                key={dayNum}
                                                                type="button"
                                                                disabled={busyAction}
                                                                onClick={() => handleToggleMemberWeeklyOff(m, dayNum)}
                                                                style={{
                                                                    padding: '3px 7px',
                                                                    borderRadius: '5px',
                                                                    fontSize: '11px',
                                                                    fontWeight: 700,
                                                                    cursor: 'pointer',
                                                                    border: isOff ? '1px solid rgba(239, 68, 68, 0.55)' : '1px solid #334155',
                                                                    background: isOff ? 'rgba(239, 68, 68, 0.22)' : '#1e293b',
                                                                    color: isOff ? '#fca5a5' : '#94a3b8',
                                                                }}
                                                            >
                                                                {ISO_WEEKDAY_SHORT[dayNum]}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                                <button
                                                    type="button"
                                                    disabled={busyAction}
                                                    onClick={() => handleDeleteMember(m.id, m.name)}
                                                    style={{
                                                        background: 'none',
                                                        border: '1px solid rgba(239, 68, 68, 0.3)',
                                                        color: '#fca5a5',
                                                        borderRadius: '6px',
                                                        padding: '3px 8px',
                                                        fontSize: '11px',
                                                        cursor: 'pointer',
                                                    }}
                                                >
                                                    🗑️
                                                </button>
                                            </div>
                                        ))}
                                    </div>

                                    {/* Add New Member */}
                                    <form
                                        onSubmit={handleAddMember}
                                        style={{
                                            padding: '12px',
                                            borderRadius: '10px',
                                            background: '#0f172a',
                                            border: '1px solid #334155',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            gap: '8px',
                                        }}
                                    >
                                        <div style={{ fontSize: '12px', fontWeight: 700, color: '#cbd5e1' }}>➕ Yeni Kişi Ekle</div>
                                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                                            <input
                                                type="text"
                                                placeholder="Ad Soyad"
                                                required
                                                value={newMemberName}
                                                onChange={(e) => setNewMemberName(e.target.value)}
                                                style={{ flex: '1 1 160px', padding: '7px 10px', borderRadius: '6px', background: '#1e293b', color: '#fff', border: '1px solid #475569', fontSize: '12.5px' }}
                                            />
                                            <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                                                <span style={{ fontSize: '11px', color: '#94a3b8' }}>Sabit Yok:</span>
                                                {[1, 2, 3, 4, 5, 6].map((dayNum) => {
                                                    const checked = newMemberOffDays.includes(dayNum);
                                                    return (
                                                        <button
                                                            key={dayNum}
                                                            type="button"
                                                            onClick={() =>
                                                                setNewMemberOffDays((prev) =>
                                                                    checked ? prev.filter((d) => d !== dayNum) : [...prev, dayNum]
                                                                )
                                                            }
                                                            style={{
                                                                padding: '3px 6px',
                                                                borderRadius: '5px',
                                                                fontSize: '11px',
                                                                fontWeight: 700,
                                                                cursor: 'pointer',
                                                                border: checked ? '1px solid rgba(239, 68, 68, 0.55)' : '1px solid #334155',
                                                                background: checked ? 'rgba(239, 68, 68, 0.22)' : '#1e293b',
                                                                color: checked ? '#fca5a5' : '#94a3b8',
                                                            }}
                                                        >
                                                            {ISO_WEEKDAY_SHORT[dayNum]}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                            <button
                                                type="submit"
                                                disabled={busyAction}
                                                style={{
                                                    padding: '7px 14px',
                                                    borderRadius: '6px',
                                                    border: 'none',
                                                    background: '#10b981',
                                                    color: '#ffffff',
                                                    fontWeight: 700,
                                                    fontSize: '12.5px',
                                                    cursor: 'pointer',
                                                }}
                                            >
                                                Ekle
                                            </button>
                                        </div>
                                    </form>

                                    {/* Test Sound Chime */}
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '6px', borderTop: '1px solid #334155' }}>
                                        <span style={{ fontSize: '11.5px', color: '#94a3b8' }}>
                                            🔔 Kapanıştan 30 dk önce (Hafta içi 17:30, Cmt 16:30) otomatik uyarı çalar.
                                        </span>
                                        <button
                                            type="button"
                                            onClick={playAlertChime}
                                            style={{
                                                padding: '6px 12px',
                                                borderRadius: '6px',
                                                background: 'rgba(245, 158, 11, 0.2)',
                                                color: '#fde047',
                                                border: '1px solid rgba(245, 158, 11, 0.45)',
                                                fontSize: '11.5px',
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                            }}
                                        >
                                            🔊 Sesi Test Et
                                        </button>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
}
