'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import {
    Truck,
    Sparkles,
    Trash2,
    Utensils,
    Droplets,
    Bell,
    Volume2,
    VolumeX,
    ChevronLeft,
    ChevronRight,
    SlidersHorizontal,
    Calendar,
    Scale,
    X,
    Plus,
    Clock,
    Palmtree,
} from 'lucide-react';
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

const TASK_VISUALS: Record<
    DutyTaskKey,
    { label: string; accent: string; softBg: string; Icon: any }
> = {
    TOILET: {
        label: 'Tuvalet',
        accent: '#E11D48',
        softBg: 'rgba(225, 29, 72, 0.12)',
        Icon: Droplets,
    },
    MOP: {
        label: 'Paspas',
        accent: '#8B5CF6',
        softBg: 'rgba(139, 92, 246, 0.12)',
        Icon: Sparkles,
    },
    TRASH: {
        label: 'Çöp',
        accent: '#0EA5E9',
        softBg: 'rgba(14, 165, 233, 0.12)',
        Icon: Trash2,
    },
    KITCHEN: {
        label: 'Mutfak',
        accent: '#10B981',
        softBg: 'rgba(16, 185, 129, 0.12)',
        Icon: Utensils,
    },
};

function formatShortTrDate(dateStr: string): string {
    const [, m, d] = dateStr.split('-');
    return `${Number(d)} ${MONTH_LABELS_TR[m] || m}`;
}

function formatMonthYearTr(monthKey: string): string {
    const [y, m] = monthKey.split('-');
    return `${MONTH_LABELS_TR[m] || m} ${y}`;
}

function playAlertChime() {
    if (typeof window === 'undefined') return;
    try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const notes = [587.33, 783.99, 1046.5];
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
        console.warn('Alert chime blocked:', err);
    }
}

export default function DutySchedulePanel() {
    const [data, setData] = useState<DutyViewData | null>(null);
    const [selectedWeekStart, setSelectedWeekStart] = useState<string | undefined>(undefined);
    const [loading, setLoading] = useState(true);
    const [busyAction, setBusyAction] = useState(false);

    const [alertInfo, setAlertInfo] = useState(() => getClosingAlertStatus(new Date(), false));
    const [soundMuted, setSoundMuted] = useState(false);
    const lastChimeTimestampRef = useRef<number>(0);

    const [showModal, setShowModal] = useState(false);
    const [modalTab, setModalTab] = useState<'EXCEPTIONS' | 'TEAM'>('EXCEPTIONS');

    const [excType, setExcType] = useState<'ANNUAL_LEAVE' | 'ABSENT' | 'HOLIDAY'>('ANNUAL_LEAVE');
    const [excMemberId, setExcMemberId] = useState('');
    const [excStartDate, setExcStartDate] = useState('');
    const [excEndDate, setExcEndDate] = useState('');
    const [excNote, setExcNote] = useState('');
    const [modalError, setModalError] = useState('');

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

    useEffect(() => {
        loadSchedule();
        const interval = setInterval(() => loadSchedule(), 30000);
        return () => clearInterval(interval);
    }, [loadSchedule]);

    useEffect(() => {
        try {
            if (localStorage.getItem('tv_duty_sound_muted') === 'true') {
                setSoundMuted(true);
            }
        } catch {}
    }, []);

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
            <div
                className="tv-surface"
                style={{
                    marginTop: '16px',
                    padding: '22px',
                    color: 'var(--tv-text-faint)',
                    fontSize: '13px',
                    textAlign: 'center',
                }}
            >
                Servis & Temizlik Nöbet Takvimi yükleniyor...
            </div>
        );
    }

    const activeMembers = data.members.filter((m) => m.isActive);
    const selectedServiceMember = activeMembers.find((m) => m.id === data.selectedWeekServiceMemberId);
    const todayDay = data.todayDay;
    const isViewingCurrentWeek = data.selectedWeekStart === data.currentWeekStart;
    const maxBalancePoints = Math.max(1, ...data.balances.map((b) => b.monthPoints));

    const renderDutyRow = (taskKey: DutyTaskKey, memberName: string) => {
        const visual = TASK_VISUALS[taskKey];
        const meta = DUTY_TASKS[taskKey];
        const Icon = visual.Icon;

        return (
            <div
                key={`${taskKey}-${memberName}`}
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                    padding: '6px 8px',
                    borderRadius: '8px',
                    background: 'var(--tv-pill-bg)',
                    borderLeft: `2.5px solid ${visual.accent}`,
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
                    <Icon size={13} strokeWidth={2} style={{ color: visual.accent, flexShrink: 0 }} />
                    <span style={{ fontSize: '11.5px', fontWeight: 500, color: 'var(--tv-text-muted)', whiteSpace: 'nowrap' }}>
                        {visual.label}
                    </span>
                    {meta.weight > 1 && (
                        <span
                            style={{
                                fontSize: '9.5px',
                                fontWeight: 700,
                                padding: '1px 5px',
                                borderRadius: '4px',
                                background: visual.softBg,
                                color: visual.accent,
                            }}
                        >
                            2x
                        </span>
                    )}
                </div>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--tv-text)', whiteSpace: 'nowrap' }}>
                    {memberName}
                </span>
            </div>
        );
    };

    const inputStyle: React.CSSProperties = {
        width: '100%',
        padding: '8px 10px',
        borderRadius: '8px',
        background: 'var(--tv-input-bg)',
        color: 'var(--tv-text)',
        border: '1px solid var(--tv-border-strong)',
        fontSize: '12.5px',
        outline: 'none',
    };

    return (
        <section style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '14px', width: '100%' }}>
            {/* ─── 30-MIN CLOSING ALERT BANNER ─── */}
            {alertInfo.isAlertWindow && todayDay && todayDay.assignments.length > 0 && (
                <div
                    style={{
                        background: 'var(--tv-alert-bg)',
                        border: '1px solid rgba(245, 158, 11, 0.45)',
                        borderLeft: '4px solid #F59E0B',
                        borderRadius: '14px',
                        padding: '14px 18px',
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '14px',
                        boxShadow: '0 8px 28px rgba(245, 158, 11, 0.14)',
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div
                            style={{
                                width: '38px',
                                height: '38px',
                                borderRadius: '10px',
                                background: 'rgba(245, 158, 11, 0.18)',
                                border: '1px solid rgba(245, 158, 11, 0.35)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: '#D97706',
                                flexShrink: 0,
                            }}
                        >
                            <Bell size={19} strokeWidth={2.2} />
                        </div>
                        <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '15px', fontWeight: 800, color: 'var(--tv-alert-title)', letterSpacing: '-0.01em' }}>
                                    Temizlik Zamanı
                                </span>
                                <span
                                    style={{
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        padding: '2px 8px',
                                        borderRadius: '999px',
                                        background: '#F59E0B',
                                        color: '#0F172A',
                                        fontVariantNumeric: 'tabular-nums',
                                    }}
                                >
                                    Kapanışa {alertInfo.minutesLeft} dk ({alertInfo.closingLabel})
                                </span>
                            </div>
                            <div style={{ fontSize: '12px', color: 'var(--tv-text-secondary)', marginTop: '2px' }}>
                                Bugünkü görevliler kapanış öncesinde alanlarını tamamlamalıdır.
                            </div>
                        </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        {todayDay.assignments.map((a) => {
                            const v = TASK_VISUALS[a.task];
                            const Icon = v.Icon;
                            return (
                                <div
                                    key={`alert-${a.task}`}
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        padding: '6px 11px',
                                        borderRadius: '8px',
                                        background: 'var(--tv-surface)',
                                        border: '1px solid var(--tv-border-strong)',
                                        fontSize: '12.5px',
                                    }}
                                >
                                    <Icon size={13} style={{ color: v.accent }} />
                                    <span style={{ color: 'var(--tv-text-muted)', fontWeight: 500 }}>{v.label}:</span>
                                    <span style={{ color: 'var(--tv-text)', fontWeight: 700 }}>{a.memberName}</span>
                                </div>
                            );
                        })}
                        <button className="tv-btn" onClick={toggleMute}>
                            {soundMuted ? <VolumeX size={14} /> : <Volume2 size={14} style={{ color: '#F59E0B' }} />}
                            <span>{soundMuted ? 'Sesi Aç' : 'Sustur'}</span>
                        </button>
                    </div>
                </div>
            )}

            {/* ─── MAIN DUTY BOARD SURFACE ─── */}
            <div className="tv-surface" style={{ overflow: 'hidden' }}>
                {/* Header Bar */}
                <div
                    style={{
                        padding: '12px 18px',
                        borderBottom: '1px solid var(--tv-border)',
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px',
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <div
                            style={{
                                width: '28px',
                                height: '28px',
                                borderRadius: '8px',
                                background: 'rgba(139, 92, 246, 0.12)',
                                border: '1px solid rgba(139, 92, 246, 0.25)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: '#8B5CF6',
                            }}
                        >
                            <Calendar size={15} strokeWidth={2} />
                        </div>
                        <h2 style={{ margin: 0, fontSize: '14.5px', fontWeight: 700, color: 'var(--tv-text)', letterSpacing: '-0.01em' }}>
                            Servis & Atölye Nöbet Takvimi
                        </h2>
                        <span
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                fontSize: '11px',
                                color: 'var(--tv-text-muted)',
                                background: 'var(--tv-card)',
                                border: '1px solid var(--tv-border)',
                                padding: '3px 9px',
                                borderRadius: '999px',
                                fontWeight: 500,
                            }}
                        >
                            <Clock size={11} style={{ color: 'var(--tv-text-faint)' }} />
                            {alertInfo.workingHoursLabel}
                        </span>
                    </div>

                    {/* Controls */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <div
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                background: 'var(--tv-card)',
                                border: '1px solid var(--tv-border-strong)',
                                borderRadius: '9px',
                                padding: '2px',
                                gap: '2px',
                            }}
                        >
                            <button
                                type="button"
                                onClick={() => handleWeekShift(-7)}
                                disabled={busyAction}
                                style={{
                                    background: 'transparent',
                                    color: 'var(--tv-text-secondary)',
                                    border: 'none',
                                    borderRadius: '7px',
                                    padding: '5px 8px',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                }}
                                title="Önceki Hafta"
                            >
                                <ChevronLeft size={15} />
                            </button>
                            <span
                                style={{
                                    fontSize: '12px',
                                    fontWeight: 600,
                                    color: 'var(--tv-text)',
                                    padding: '0 8px',
                                    whiteSpace: 'nowrap',
                                    fontVariantNumeric: 'tabular-nums',
                                }}
                            >
                                {formatShortTrDate(data.selectedWeekStart)} – {formatShortTrDate(data.selectedWeekEnd)}
                            </span>
                            <button
                                type="button"
                                onClick={() => handleWeekShift(7)}
                                disabled={busyAction}
                                style={{
                                    background: 'transparent',
                                    color: 'var(--tv-text-secondary)',
                                    border: 'none',
                                    borderRadius: '7px',
                                    padding: '5px 8px',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                }}
                                title="Sonraki Hafta"
                            >
                                <ChevronRight size={15} />
                            </button>
                        </div>

                        {!isViewingCurrentWeek && (
                            <button
                                type="button"
                                className="tv-btn"
                                onClick={handleJumpToday}
                                disabled={busyAction}
                                style={{
                                    color: 'var(--tv-accent-sky)',
                                    borderColor: 'rgba(14, 165, 233, 0.35)',
                                    background: 'rgba(14, 165, 233, 0.1)',
                                }}
                            >
                                Bugün
                            </button>
                        )}

                        <button
                            type="button"
                            className="tv-btn"
                            onClick={toggleMute}
                            title={soundMuted ? 'Uyarı Sesi Kapalı' : 'Kapanıştan 30 dk Önce Sesli Uyarı Açık'}
                            style={{ padding: '7px 9px' }}
                        >
                            {soundMuted ? (
                                <VolumeX size={14} style={{ color: 'var(--tv-text-faint)' }} />
                            ) : (
                                <Volume2 size={14} style={{ color: '#F59E0B' }} />
                            )}
                        </button>

                        <button
                            type="button"
                            className="tv-btn"
                            onClick={() => {
                                setModalError('');
                                setShowModal(true);
                            }}
                        >
                            <SlidersHorizontal size={13} />
                            <span>İzin & Ekip Yönet</span>
                        </button>
                    </div>
                </div>

                {/* ─── BENTO SUMMARY ROW ─── */}
                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))',
                        gap: '12px',
                        padding: '14px 18px',
                        borderBottom: '1px solid var(--tv-border)',
                        background: 'var(--tv-surface-subtle)',
                    }}
                >
                    {/* Card 1: Weekly Service Staff */}
                    <div
                        style={{
                            background: 'var(--tv-card)',
                            border: '1px solid var(--tv-border)',
                            borderRadius: '12px',
                            padding: '14px 16px',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            gap: '12px',
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                                <Truck size={14} style={{ color: '#0EA5E9' }} strokeWidth={2} />
                                <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--tv-text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                                    {isViewingCurrentWeek ? 'Bu Hafta Serviste' : 'Seçili Hafta Serviste'}
                                </span>
                            </div>
                            <span style={{ fontSize: '10.5px', color: 'var(--tv-text-faint)', fontWeight: 500 }}>
                                Sadece Çöp
                            </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                                <div
                                    style={{
                                        width: '36px',
                                        height: '36px',
                                        borderRadius: '10px',
                                        background: selectedServiceMember ? 'rgba(14, 165, 233, 0.14)' : 'var(--tv-pill-bg)',
                                        border: selectedServiceMember ? '1px solid rgba(14, 165, 233, 0.3)' : '1px solid var(--tv-border)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        fontSize: '14px',
                                        fontWeight: 800,
                                        color: selectedServiceMember ? 'var(--tv-accent-sky)' : 'var(--tv-text-faint)',
                                        flexShrink: 0,
                                    }}
                                >
                                    {selectedServiceMember ? selectedServiceMember.name.charAt(0).toUpperCase() : '?'}
                                </div>
                                <div style={{ minWidth: 0 }}>
                                    <div style={{ fontSize: '20px', fontWeight: 800, color: selectedServiceMember ? 'var(--tv-text)' : 'var(--tv-text-faint)', letterSpacing: '-0.02em', lineHeight: 1.1 }}>
                                        {selectedServiceMember ? selectedServiceMember.name : 'Seçilmedi'}
                                    </div>
                                    <div style={{ fontSize: '11px', color: 'var(--tv-text-faint)', marginTop: '2px' }}>
                                        Hafta boyu aktif servis görevlisi
                                    </div>
                                </div>
                            </div>

                            <select
                                value={data.selectedWeekServiceMemberId || ''}
                                onChange={(e) => handleServiceChange(e.target.value)}
                                disabled={busyAction}
                                style={{
                                    background: 'var(--tv-input-bg)',
                                    color: 'var(--tv-text)',
                                    border: '1px solid var(--tv-border-strong)',
                                    borderRadius: '8px',
                                    padding: '6px 10px',
                                    fontSize: '12px',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    outline: 'none',
                                }}
                            >
                                <option value="">Seçilmedi</option>
                                {activeMembers.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* Card 2: Today's Assignments & Quick Attendance */}
                    <div
                        style={{
                            background: 'var(--tv-card)',
                            border: '1px solid var(--tv-border)',
                            borderRadius: '12px',
                            padding: '14px 16px',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            gap: '10px',
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                                <Sparkles size={14} style={{ color: '#10B981' }} strokeWidth={2} />
                                <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--tv-text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                                    Bugün · {formatShortTrDate(data.todayStr)} ({todayDay ? ISO_WEEKDAY_SHORT[todayDay.isoWeekday] : ''})
                                </span>
                            </div>
                            {todayDay?.isToiletDay && todayDay.isWorkday && (
                                <span
                                    style={{
                                        fontSize: '10px',
                                        fontWeight: 700,
                                        color: 'var(--tv-accent-rose)',
                                        background: 'rgba(225, 29, 72, 0.12)',
                                        padding: '2px 7px',
                                        borderRadius: '999px',
                                    }}
                                >
                                    Tuvalet Günü
                                </span>
                            )}
                            {todayDay?.isMopDay && todayDay.isWorkday && (
                                <span
                                    style={{
                                        fontSize: '10px',
                                        fontWeight: 700,
                                        color: '#8B5CF6',
                                        background: 'rgba(139, 92, 246, 0.12)',
                                        padding: '2px 7px',
                                        borderRadius: '999px',
                                    }}
                                >
                                    Paspas Günü
                                </span>
                            )}
                        </div>

                        {!todayDay || !todayDay.isWorkday ? (
                            <div style={{ fontSize: '13px', color: 'var(--tv-text-faint)', padding: '12px 0', fontWeight: 500 }}>
                                {todayDay?.isHoliday ? `Resmi Tatil (${todayDay.holidayNote || 'Kapalı'})` : 'Pazar — Atölye Kapalı'}
                            </div>
                        ) : (
                            <>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                                    {todayDay.assignments.map((a) => renderDutyRow(a.task, a.memberName))}
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', paddingTop: '6px', borderTop: '1px solid var(--tv-border)' }}>
                                    <span style={{ fontSize: '10.5px', color: 'var(--tv-text-faint)', fontWeight: 600, marginRight: '2px' }}>Yoklama:</span>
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
                                                        ? 'Geldi olarak işaretle'
                                                        : ms.status === 'AVAILABLE'
                                                            ? 'Bugün GELMEDİ olarak işaretle'
                                                            : ms.status === 'ANNUAL_LEAVE'
                                                                ? 'Yıllık İzin'
                                                                : 'Haftalık Sabit İzin'
                                                }
                                                style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '5px',
                                                    fontSize: '11px',
                                                    fontWeight: 600,
                                                    padding: '3px 8px',
                                                    borderRadius: '999px',
                                                    cursor: canQuickToggle ? 'pointer' : 'default',
                                                    border: isAbsent
                                                        ? '1px solid rgba(225, 29, 72, 0.35)'
                                                        : isOff
                                                            ? '1px solid var(--tv-border)'
                                                            : '1px solid rgba(16, 185, 129, 0.3)',
                                                    background: isAbsent
                                                        ? 'rgba(225, 29, 72, 0.12)'
                                                        : isOff
                                                            ? 'var(--tv-pill-bg)'
                                                            : 'rgba(16, 185, 129, 0.1)',
                                                    color: isAbsent ? 'var(--tv-accent-rose)' : isOff ? 'var(--tv-text-faint)' : 'var(--tv-accent-emerald)',
                                                }}
                                            >
                                                <span
                                                    style={{
                                                        width: '5px',
                                                        height: '5px',
                                                        borderRadius: '50%',
                                                        background: isAbsent ? '#E11D48' : isOff ? '#94A3B8' : '#10B981',
                                                    }}
                                                />
                                                <span>{ms.memberName}</span>
                                                {isAbsent && <span style={{ fontSize: '9.5px', opacity: 0.85 }}>Gelmedi</span>}
                                                {ms.status === 'WEEKLY_OFF' && <span style={{ fontSize: '9.5px', opacity: 0.75 }}>İzinli</span>}
                                                {ms.status === 'ANNUAL_LEAVE' && <span style={{ fontSize: '9.5px', opacity: 0.85 }}>Y. İzin</span>}
                                            </button>
                                        );
                                    })}
                                </div>
                            </>
                        )}
                    </div>

                    {/* Card 3: Monthly & Carry-Over Fairness Balance */}
                    <div
                        style={{
                            background: 'var(--tv-card)',
                            border: '1px solid var(--tv-border)',
                            borderRadius: '12px',
                            padding: '14px 16px',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            gap: '10px',
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                                <Scale size={14} style={{ color: '#8B5CF6' }} strokeWidth={2} />
                                <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--tv-text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                                    Puan Dengesi · {formatMonthYearTr(data.selectedMonthKey)}
                                </span>
                            </div>
                            <span style={{ fontSize: '10px', color: 'var(--tv-text-faint)' }}>Tuvalet 2x</span>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
                            {data.balances.map((b) => {
                                const barPct = Math.round((b.monthPoints / maxBalancePoints) * 100);
                                return (
                                    <div key={b.memberId} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px' }}>
                                            <span style={{ fontWeight: 600, color: 'var(--tv-text)' }}>{b.memberName}</span>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontVariantNumeric: 'tabular-nums' }}>
                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '11px', color: 'var(--tv-accent-rose)' }} title="Bu ayki tuvalet görevi">
                                                    <Droplets size={11} /> {b.toiletCountMonth}
                                                </span>
                                                <span style={{ fontWeight: 700, color: 'var(--tv-text)', fontSize: '12px' }}>
                                                    {b.monthPoints}p
                                                </span>
                                                <span
                                                    style={{
                                                        fontSize: '10.5px',
                                                        fontWeight: 700,
                                                        minWidth: '30px',
                                                        textAlign: 'right',
                                                        color: b.carryOverDiff === 0 ? 'var(--tv-accent-emerald)' : b.carryOverDiff > 0 ? 'var(--tv-accent-amber)' : 'var(--tv-accent-sky)',
                                                    }}
                                                    title="Genel devreden denge farkı"
                                                >
                                                    {b.carryOverDiff === 0 ? '±0' : b.carryOverDiff > 0 ? `+${b.carryOverDiff}` : `${b.carryOverDiff}`}
                                                </span>
                                            </div>
                                        </div>
                                        <div style={{ height: '3.5px', width: '100%', borderRadius: '999px', background: 'var(--tv-bar-track)', overflow: 'hidden' }}>
                                            <div
                                                style={{
                                                    height: '100%',
                                                    width: `${b.monthPoints > 0 ? Math.max(barPct, 8) : 0}%`,
                                                    borderRadius: '999px',
                                                    background: 'linear-gradient(90deg, #6366F1, #0EA5E9)',
                                                    transition: 'width 350ms ease',
                                                }}
                                            />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {/* ─── 6-DAY CONTINUOUS WEEKLY CALENDAR ─── */}
                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
                        gap: '10px',
                        padding: '14px 18px 18px',
                    }}
                >
                    {data.weekDays.map((day: ComputedDutyDay) => {
                        const isToday = day.date === data.todayStr;
                        return (
                            <div
                                key={day.date}
                                style={{
                                    background: isToday ? 'var(--tv-today-bg)' : 'var(--tv-card)',
                                    border: isToday ? '1px solid var(--tv-today-border)' : '1px solid var(--tv-border)',
                                    borderRadius: '12px',
                                    padding: '12px',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'space-between',
                                    gap: '10px',
                                    position: 'relative',
                                    overflow: 'hidden',
                                }}
                            >
                                {isToday && (
                                    <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '2.5px', background: '#0EA5E9' }} />
                                )}

                                {/* Day Header */}
                                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '6px', paddingBottom: '8px', borderBottom: '1px solid var(--tv-border)' }}>
                                    <div>
                                        <div style={{ fontSize: '13px', fontWeight: 700, color: isToday ? 'var(--tv-accent-sky)' : 'var(--tv-text)', letterSpacing: '-0.01em' }}>
                                            {ISO_WEEKDAY_LABELS[day.isoWeekday]}
                                        </div>
                                        <div style={{ fontSize: '11px', color: 'var(--tv-text-faint)', marginTop: '1px', fontVariantNumeric: 'tabular-nums' }}>
                                            {formatShortTrDate(day.date)} · {day.isoWeekday === 6 ? '17:00' : '18:00'}
                                        </div>
                                    </div>
                                    {isToday && (
                                        <span
                                            style={{
                                                fontSize: '9.5px',
                                                fontWeight: 700,
                                                padding: '2px 7px',
                                                borderRadius: '999px',
                                                background: 'rgba(14, 165, 233, 0.16)',
                                                color: 'var(--tv-accent-sky)',
                                                letterSpacing: '0.04em',
                                            }}
                                        >
                                            BUGÜN
                                        </span>
                                    )}
                                </div>

                                {/* Task List */}
                                {day.isHoliday ? (
                                    <div style={{ padding: '20px 6px', textAlign: 'center', color: 'var(--tv-accent-amber)', fontSize: '12px', fontWeight: 600 }}>
                                        Resmi Tatil
                                        {day.holidayNote && (
                                            <div style={{ fontSize: '11px', color: 'var(--tv-text-faint)', marginTop: '3px', fontWeight: 400 }}>
                                                {day.holidayNote}
                                            </div>
                                        )}
                                    </div>
                                ) : day.assignments.length === 0 ? (
                                    <div style={{ padding: '20px 6px', textAlign: 'center', color: 'var(--tv-text-faint)', fontSize: '11.5px' }}>
                                        Mevcut personel yok
                                    </div>
                                ) : (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                        {day.assignments.map((a) => renderDutyRow(a.task, a.memberName))}
                                    </div>
                                )}

                                {/* Subtle Attendance Chips */}
                                {!day.isHoliday && (
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', paddingTop: '8px', borderTop: '1px solid var(--tv-border)' }}>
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
                                                            ? `${ms.memberName}: Gelmedi — geri almak için tıklayın`
                                                            : ms.status === 'AVAILABLE'
                                                                ? `${ms.memberName}: Mevcut — GELMEDİ işaretlemek için tıklayın`
                                                                : isAnnual
                                                                    ? `${ms.memberName}: Yıllık İzin`
                                                                    : `${ms.memberName}: Haftalık Sabit İzin`
                                                    }
                                                    style={{
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: '4px',
                                                        fontSize: '10.5px',
                                                        fontWeight: 600,
                                                        padding: '2px 7px',
                                                        borderRadius: '999px',
                                                        cursor: canToggle ? 'pointer' : 'default',
                                                        border: isAbsent
                                                            ? '1px solid rgba(225, 29, 72, 0.35)'
                                                            : isAnnual
                                                                ? '1px solid rgba(245, 158, 11, 0.35)'
                                                                : '1px solid var(--tv-border)',
                                                        background: isAbsent
                                                            ? 'rgba(225, 29, 72, 0.12)'
                                                            : isAnnual
                                                                ? 'rgba(245, 158, 11, 0.12)'
                                                                : 'var(--tv-pill-bg)',
                                                        color: isAbsent
                                                            ? 'var(--tv-accent-rose)'
                                                            : isAnnual
                                                                ? 'var(--tv-accent-amber)'
                                                                : isWeeklyOff
                                                                    ? 'var(--tv-text-faint)'
                                                                    : 'var(--tv-text-secondary)',
                                                        opacity: isWeeklyOff ? 0.6 : 1,
                                                        textDecoration: isAbsent || isWeeklyOff || isAnnual ? 'line-through' : 'none',
                                                    }}
                                                >
                                                    {ms.isOnService && ms.status === 'AVAILABLE' && (
                                                        <Truck size={10} style={{ color: '#0EA5E9' }} />
                                                    )}
                                                    <span>{ms.memberName}</span>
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

            {/* ─── MANAGEMENT MODAL ─── */}
            {showModal && (
                <div
                    onClick={() => !busyAction && setShowModal(false)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(15, 23, 42, 0.65)',
                        backdropFilter: 'blur(6px)',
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
                            background: 'var(--tv-surface)',
                            border: '1px solid var(--tv-border-strong)',
                            borderRadius: '16px',
                            color: 'var(--tv-text)',
                            boxShadow: '0 24px 64px rgba(0, 0, 0, 0.35)',
                        }}
                    >
                        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--tv-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 700, letterSpacing: '-0.01em' }}>
                                    Nöbet, İzin & Tatil Yönetimi
                                </h3>
                                <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--tv-text-faint)' }}>
                                    Yapılan değişiklikler takvimi ve puan dengesini anında günceller.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowModal(false)}
                                style={{
                                    background: 'var(--tv-pill-bg)',
                                    border: '1px solid var(--tv-border-strong)',
                                    color: 'var(--tv-text-muted)',
                                    borderRadius: '8px',
                                    width: '30px',
                                    height: '30px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    cursor: 'pointer',
                                }}
                            >
                                <X size={15} />
                            </button>
                        </div>

                        {/* Segmented Tabs */}
                        <div style={{ padding: '12px 20px 0' }}>
                            <div
                                style={{
                                    display: 'inline-flex',
                                    background: 'var(--tv-card)',
                                    border: '1px solid var(--tv-border)',
                                    borderRadius: '10px',
                                    padding: '3px',
                                    gap: '3px',
                                }}
                            >
                                <button
                                    type="button"
                                    onClick={() => setModalTab('EXCEPTIONS')}
                                    style={{
                                        padding: '7px 14px',
                                        borderRadius: '7px',
                                        border: 'none',
                                        background: modalTab === 'EXCEPTIONS' ? 'var(--tv-pill-active)' : 'transparent',
                                        color: modalTab === 'EXCEPTIONS' ? 'var(--tv-text)' : 'var(--tv-text-muted)',
                                        fontWeight: 600,
                                        fontSize: '12.5px',
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        boxShadow: modalTab === 'EXCEPTIONS' ? 'var(--tv-shadow)' : 'none',
                                    }}
                                >
                                    <Palmtree size={13} /> Yıllık İzin & Tatiller
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setModalTab('TEAM')}
                                    style={{
                                        padding: '7px 14px',
                                        borderRadius: '7px',
                                        border: 'none',
                                        background: modalTab === 'TEAM' ? 'var(--tv-pill-active)' : 'transparent',
                                        color: modalTab === 'TEAM' ? 'var(--tv-text)' : 'var(--tv-text-muted)',
                                        fontWeight: 600,
                                        fontSize: '12.5px',
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        boxShadow: modalTab === 'TEAM' ? 'var(--tv-shadow)' : 'none',
                                    }}
                                >
                                    <SlidersHorizontal size={13} /> Ekip & Sabit İzinler
                                </button>
                            </div>
                        </div>

                        <div style={{ padding: '16px 20px 20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                            {modalError && (
                                <div style={{ padding: '9px 12px', borderRadius: '8px', background: 'rgba(225, 29, 72, 0.12)', border: '1px solid rgba(225, 29, 72, 0.35)', color: 'var(--tv-accent-rose)', fontSize: '12.5px' }}>
                                    {modalError}
                                </div>
                            )}

                            {modalTab === 'EXCEPTIONS' ? (
                                <>
                                    <form
                                        onSubmit={handleCreateException}
                                        style={{
                                            background: 'var(--tv-card)',
                                            border: '1px solid var(--tv-border)',
                                            borderRadius: '12px',
                                            padding: '14px',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            gap: '10px',
                                        }}
                                    >
                                        <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--tv-text-secondary)' }}>
                                            Yeni İzin, Devamsızlık veya Resmi Tatil Ekle
                                        </div>

                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' }}>
                                            <div>
                                                <label style={{ display: 'block', fontSize: '11px', color: 'var(--tv-text-faint)', marginBottom: '4px', fontWeight: 600 }}>Tür</label>
                                                <select value={excType} onChange={(e) => setExcType(e.target.value as any)} style={inputStyle}>
                                                    <option value="ANNUAL_LEAVE">Yıllık İzin</option>
                                                    <option value="ABSENT">Gelmedi (Manuel)</option>
                                                    <option value="HOLIDAY">Resmi Tatil / Kapalı</option>
                                                </select>
                                            </div>

                                            {excType !== 'HOLIDAY' && (
                                                <div>
                                                    <label style={{ display: 'block', fontSize: '11px', color: 'var(--tv-text-faint)', marginBottom: '4px', fontWeight: 600 }}>Kişi</label>
                                                    <select value={excMemberId} onChange={(e) => setExcMemberId(e.target.value)} style={inputStyle}>
                                                        {activeMembers.map((m) => (
                                                            <option key={m.id} value={m.id}>{m.name}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                            )}

                                            <div>
                                                <label style={{ display: 'block', fontSize: '11px', color: 'var(--tv-text-faint)', marginBottom: '4px', fontWeight: 600 }}>Başlangıç</label>
                                                <input
                                                    type="date"
                                                    required
                                                    value={excStartDate}
                                                    onChange={(e) => {
                                                        setExcStartDate(e.target.value);
                                                        if (!excEndDate || excEndDate < e.target.value) setExcEndDate(e.target.value);
                                                    }}
                                                    style={inputStyle}
                                                />
                                            </div>

                                            <div>
                                                <label style={{ display: 'block', fontSize: '11px', color: 'var(--tv-text-faint)', marginBottom: '4px', fontWeight: 600 }}>Bitiş</label>
                                                <input
                                                    type="date"
                                                    required
                                                    value={excEndDate}
                                                    min={excStartDate}
                                                    onChange={(e) => setExcEndDate(e.target.value)}
                                                    style={inputStyle}
                                                />
                                            </div>
                                        </div>

                                        <div style={{ display: 'flex', gap: '8px' }}>
                                            <input
                                                type="text"
                                                placeholder="Açıklama (Örn: Ramazan Bayramı, Raporlu...)"
                                                value={excNote}
                                                onChange={(e) => setExcNote(e.target.value)}
                                                style={{ ...inputStyle, flex: 1 }}
                                            />
                                            <button
                                                type="submit"
                                                disabled={busyAction}
                                                style={{
                                                    padding: '8px 16px',
                                                    borderRadius: '8px',
                                                    border: 'none',
                                                    background: '#0EA5E9',
                                                    color: '#FFFFFF',
                                                    fontWeight: 700,
                                                    fontSize: '12.5px',
                                                    cursor: 'pointer',
                                                    whiteSpace: 'nowrap',
                                                }}
                                            >
                                                Ekle & Hesapla
                                            </button>
                                        </div>
                                    </form>

                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                        <div style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--tv-text-faint)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                                            Kayıtlı İzin & Tatiller ({data.exceptions.length})
                                        </div>
                                        {data.exceptions.length === 0 ? (
                                            <div style={{ padding: '18px', textAlign: 'center', color: 'var(--tv-text-faint)', fontSize: '12.5px', background: 'var(--tv-card)', borderRadius: '10px', border: '1px solid var(--tv-border)' }}>
                                                Henüz kayıtlı izin veya tatil bulunmuyor.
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
                                                        padding: '9px 12px',
                                                        borderRadius: '10px',
                                                        background: 'var(--tv-card)',
                                                        border: '1px solid var(--tv-border)',
                                                        fontSize: '12px',
                                                    }}
                                                >
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                                        <span
                                                            style={{
                                                                fontSize: '10.5px',
                                                                fontWeight: 700,
                                                                padding: '2px 7px',
                                                                borderRadius: '5px',
                                                                background: e.type === 'HOLIDAY' ? 'rgba(245, 158, 11, 0.14)' : e.type === 'ANNUAL_LEAVE' ? 'rgba(14, 165, 233, 0.14)' : 'rgba(225, 29, 72, 0.14)',
                                                                color: e.type === 'HOLIDAY' ? 'var(--tv-accent-amber)' : e.type === 'ANNUAL_LEAVE' ? 'var(--tv-accent-sky)' : 'var(--tv-accent-rose)',
                                                            }}
                                                        >
                                                            {e.type === 'HOLIDAY' ? 'Resmi Tatil' : e.type === 'ANNUAL_LEAVE' ? 'Yıllık İzin' : 'Gelmedi'}
                                                        </span>
                                                        {e.memberName && <span style={{ fontWeight: 700, color: 'var(--tv-text)' }}>{e.memberName}</span>}
                                                        <span style={{ color: 'var(--tv-text-muted)', fontVariantNumeric: 'tabular-nums', fontSize: '11.5px' }}>
                                                            {e.startDate === e.endDate ? e.startDate : `${e.startDate} → ${e.endDate}`}
                                                        </span>
                                                        {e.note && <span style={{ color: 'var(--tv-text-faint)' }}>· {e.note}</span>}
                                                    </div>
                                                    <button
                                                        type="button"
                                                        disabled={busyAction}
                                                        onClick={() => handleRemoveException(e.id)}
                                                        style={{
                                                            background: 'rgba(225, 29, 72, 0.1)',
                                                            color: 'var(--tv-accent-rose)',
                                                            border: '1px solid rgba(225, 29, 72, 0.25)',
                                                            borderRadius: '6px',
                                                            padding: '4px 8px',
                                                            fontSize: '11px',
                                                            fontWeight: 600,
                                                            cursor: 'pointer',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: '4px',
                                                        }}
                                                    >
                                                        <Trash2 size={12} /> Sil
                                                    </button>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </>
                            ) : (
                                <>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                        {data.members.map((m) => (
                                            <div
                                                key={m.id}
                                                style={{
                                                    padding: '10px 14px',
                                                    borderRadius: '10px',
                                                    background: 'var(--tv-card)',
                                                    border: '1px solid var(--tv-border)',
                                                    display: 'flex',
                                                    flexWrap: 'wrap',
                                                    alignItems: 'center',
                                                    justifyContent: 'space-between',
                                                    gap: '10px',
                                                }}
                                            >
                                                <div style={{ fontWeight: 700, fontSize: '13.5px', minWidth: '88px', color: 'var(--tv-text)' }}>{m.name}</div>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                                                    <span style={{ fontSize: '11px', color: 'var(--tv-text-faint)', marginRight: '2px' }}>Sabit Yok:</span>
                                                    {[1, 2, 3, 4, 5, 6].map((dayNum) => {
                                                        const isOff = m.weeklyOffDays.includes(dayNum);
                                                        return (
                                                            <button
                                                                key={dayNum}
                                                                type="button"
                                                                disabled={busyAction}
                                                                onClick={() => handleToggleMemberWeeklyOff(m, dayNum)}
                                                                style={{
                                                                    padding: '4px 8px',
                                                                    borderRadius: '6px',
                                                                    fontSize: '11px',
                                                                    fontWeight: 600,
                                                                    cursor: 'pointer',
                                                                    border: isOff ? '1px solid rgba(225, 29, 72, 0.45)' : '1px solid var(--tv-border-strong)',
                                                                    background: isOff ? 'rgba(225, 29, 72, 0.14)' : 'var(--tv-surface)',
                                                                    color: isOff ? 'var(--tv-accent-rose)' : 'var(--tv-text-muted)',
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
                                                        background: 'transparent',
                                                        border: '1px solid rgba(225, 29, 72, 0.25)',
                                                        color: 'var(--tv-accent-rose)',
                                                        borderRadius: '6px',
                                                        padding: '5px 7px',
                                                        cursor: 'pointer',
                                                        display: 'inline-flex',
                                                    }}
                                                    title="Kişiyi Sil"
                                                >
                                                    <Trash2 size={13} />
                                                </button>
                                            </div>
                                        ))}
                                    </div>

                                    <form
                                        onSubmit={handleAddMember}
                                        style={{
                                            padding: '14px',
                                            borderRadius: '12px',
                                            background: 'var(--tv-card)',
                                            border: '1px solid var(--tv-border)',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            gap: '10px',
                                        }}
                                    >
                                        <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--tv-text-secondary)' }}>Yeni Kişi Ekle</div>
                                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                                            <input
                                                type="text"
                                                placeholder="Ad Soyad"
                                                required
                                                value={newMemberName}
                                                onChange={(e) => setNewMemberName(e.target.value)}
                                                style={{ ...inputStyle, flex: '1 1 160px', width: 'auto' }}
                                            />
                                            <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                                                <span style={{ fontSize: '11px', color: 'var(--tv-text-faint)' }}>Yok:</span>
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
                                                                padding: '4px 7px',
                                                                borderRadius: '6px',
                                                                fontSize: '11px',
                                                                fontWeight: 600,
                                                                cursor: 'pointer',
                                                                border: checked ? '1px solid rgba(225, 29, 72, 0.45)' : '1px solid var(--tv-border-strong)',
                                                                background: checked ? 'rgba(225, 29, 72, 0.14)' : 'var(--tv-surface)',
                                                                color: checked ? 'var(--tv-accent-rose)' : 'var(--tv-text-muted)',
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
                                                    padding: '8px 14px',
                                                    borderRadius: '8px',
                                                    border: 'none',
                                                    background: '#10B981',
                                                    color: '#FFFFFF',
                                                    fontWeight: 700,
                                                    fontSize: '12.5px',
                                                    cursor: 'pointer',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '5px',
                                                }}
                                            >
                                                <Plus size={14} /> Ekle
                                            </button>
                                        </div>
                                    </form>

                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '8px', borderTop: '1px solid var(--tv-border)' }}>
                                        <span style={{ fontSize: '11.5px', color: 'var(--tv-text-faint)' }}>
                                            Kapanıştan 30 dk önce (Hafta içi 17:30, Cumartesi 16:30) sesli uyarı çalar.
                                        </span>
                                        <button type="button" className="tv-btn" onClick={playAlertChime}>
                                            <Volume2 size={14} style={{ color: '#F59E0B' }} />
                                            <span>Sesi Test Et</span>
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
