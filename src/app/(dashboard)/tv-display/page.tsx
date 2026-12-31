'use client';

import { useState, useEffect, useCallback } from 'react';
import {
    RefreshCw,
    Maximize2,
    Minimize2,
    Clock,
    CheckCircle2,
    Wrench,
    MonitorPlay,
    Sun,
    Moon,
} from 'lucide-react';
import { getTvDisplayData } from '@/actions/tv-display';
import { STATUS_LABELS, STATUS_COLORS } from '@/lib/state-machine';
import { REQUEST_TYPE_LABELS, formatDate } from '@/lib/constants';
import DutySchedulePanel from '@/components/tv/DutySchedulePanel';

type TvData = Awaited<ReturnType<typeof getTvDisplayData>>;

export default function TVDisplayPage() {
    const [data, setData] = useState<TvData | null>(null);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [timeStr, setTimeStr] = useState('');
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [theme, setTheme] = useState<'dark' | 'light'>('dark');

    // Sync theme with localStorage and global Navbar data-theme attribute
    useEffect(() => {
        const syncFromDomOrStorage = () => {
            const attr = document.documentElement.getAttribute('data-theme');
            const stored = localStorage.getItem('theme');
            if (attr === 'light' || (!attr && stored === 'light')) {
                setTheme('light');
            } else {
                setTheme('dark');
            }
        };

        syncFromDomOrStorage();

        const observer = new MutationObserver(() => {
            const attr = document.documentElement.getAttribute('data-theme');
            setTheme(attr === 'light' ? 'light' : 'dark');
        });
        observer.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ['data-theme'],
        });

        return () => observer.disconnect();
    }, []);

    const toggleTheme = () => {
        const next: 'dark' | 'light' = theme === 'light' ? 'dark' : 'light';
        setTheme(next);
        try {
            localStorage.setItem('theme', next);
        } catch {}
        if (next === 'light') {
            document.documentElement.setAttribute('data-theme', 'light');
        } else {
            document.documentElement.removeAttribute('data-theme');
        }
    };

    const loadData = useCallback(async (manual = false) => {
        if (manual) setIsRefreshing(true);
        try {
            const result = await getTvDisplayData();
            setData(result);
        } catch (err) {
            console.error('TV Display load error:', err);
        } finally {
            setLoading(false);
            if (manual) setTimeout(() => setIsRefreshing(false), 300);
        }
    }, []);

    useEffect(() => {
        loadData();
        const interval = setInterval(() => loadData(false), 10000);
        return () => clearInterval(interval);
    }, [loadData]);

    useEffect(() => {
        const updateClock = () => {
            const now = new Date();
            setTimeStr(now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        };
        updateClock();
        const timer = setInterval(updateClock, 1000);
        return () => clearInterval(timer);
    }, []);

    const toggleFullscreen = () => {
        const el = document.getElementById('tv-display-root') || document.documentElement;
        if (!document.fullscreenElement) {
            el.requestFullscreen().then(() => setIsFullscreen(true)).catch((e) => console.error(e));
        } else {
            document.exitFullscreen().then(() => setIsFullscreen(false)).catch((e) => console.error(e));
        }
    };

    useEffect(() => {
        const handleFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
        document.addEventListener('fullscreenchange', handleFsChange);
        return () => document.removeEventListener('fullscreenchange', handleFsChange);
    }, []);

    if (loading && !data) {
        return (
            <div
                className={theme === 'light' ? 'tv-theme-light' : 'tv-theme-dark'}
                style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    minHeight: '100vh',
                    background: theme === 'light' ? '#F1F5F9' : '#090B10',
                    gap: '14px',
                }}
            >
                <div className="spinner" style={{ width: '40px', height: '40px' }} />
                <div style={{ fontSize: '14px', fontWeight: 500, color: '#64748B', letterSpacing: '0.02em' }}>
                    Atölye takip ekranı hazırlanıyor...
                </div>
            </div>
        );
    }

    const todayFormatted = data?.todayDateStr ? formatDate(new Date(data.todayDateStr)) : formatDate(new Date());
    const maxTechCount = Math.max(1, ...(data?.technicianStats || []).map((t) => t.completedCount));

    return (
        <div
            id="tv-display-root"
            className={`tv-display-container ${theme === 'light' ? 'tv-theme-light' : 'tv-theme-dark'}`}
            style={{
                minHeight: '100vh',
                background: 'var(--tv-bg)',
                color: 'var(--tv-text)',
                fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, system-ui, sans-serif',
                padding: '18px 22px 28px',
                boxSizing: 'border-box',
                width: '100%',
                overflowX: 'hidden',
                transition: 'background 200ms ease, color 200ms ease',
            }}
        >
            <style>{`
                .tv-theme-dark {
                    --tv-bg: radial-gradient(ellipse 90% 45% at 50% -10%, rgba(56, 189, 248, 0.08), transparent 65%), #090B10;
                    --tv-surface: #11151E;
                    --tv-surface-subtle: rgba(9, 11, 16, 0.35);
                    --tv-card: #0C0F16;
                    --tv-input-bg: #090B10;
                    --tv-border: rgba(255, 255, 255, 0.07);
                    --tv-border-strong: rgba(255, 255, 255, 0.12);
                    --tv-row-border: rgba(255, 255, 255, 0.045);
                    --tv-row-hover: rgba(255, 255, 255, 0.025);
                    --tv-thead-bg: rgba(255, 255, 255, 0.02);
                    --tv-text: #F8FAFC;
                    --tv-text-secondary: #CBD5E1;
                    --tv-text-muted: #94A3B8;
                    --tv-text-faint: #64748B;
                    --tv-pill-bg: rgba(255, 255, 255, 0.04);
                    --tv-pill-active: #1E2534;
                    --tv-bar-track: rgba(255, 255, 255, 0.06);
                    --tv-accent-sky: #7DD3FC;
                    --tv-accent-emerald: #6EE7B7;
                    --tv-accent-amber: #FCD34D;
                    --tv-accent-rose: #FDA4AF;
                    --tv-today-bg: rgba(56, 189, 248, 0.06);
                    --tv-today-border: rgba(56, 189, 248, 0.45);
                    --tv-shadow: none;
                    --tv-alert-bg: linear-gradient(95deg, rgba(245, 158, 11, 0.16) 0%, rgba(17, 21, 30, 0.96) 55%);
                    --tv-alert-title: #FEF3C7;
                }
                .tv-theme-light {
                    --tv-bg: radial-gradient(ellipse 90% 45% at 50% -10%, rgba(14, 165, 233, 0.07), transparent 65%), #F1F5F9;
                    --tv-surface: #FFFFFF;
                    --tv-surface-subtle: #F8FAFC;
                    --tv-card: #F8FAFC;
                    --tv-input-bg: #FFFFFF;
                    --tv-border: #E2E8F0;
                    --tv-border-strong: #CBD5E1;
                    --tv-row-border: #F1F5F9;
                    --tv-row-hover: #F8FAFC;
                    --tv-thead-bg: #F8FAFC;
                    --tv-text: #0F172A;
                    --tv-text-secondary: #334155;
                    --tv-text-muted: #64748B;
                    --tv-text-faint: #64748B;
                    --tv-pill-bg: #F1F5F9;
                    --tv-pill-active: #FFFFFF;
                    --tv-bar-track: #E2E8F0;
                    --tv-accent-sky: #0284C7;
                    --tv-accent-emerald: #059669;
                    --tv-accent-amber: #B45309;
                    --tv-accent-rose: #E11D48;
                    --tv-today-bg: rgba(14, 165, 233, 0.07);
                    --tv-today-border: #0EA5E9;
                    --tv-shadow: 0 1px 3px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04);
                    --tv-alert-bg: linear-gradient(95deg, rgba(245, 158, 11, 0.18) 0%, #FFFBEB 60%);
                    --tv-alert-title: #92400E;
                }
                @keyframes tvLivePulse {
                    0%, 100% { opacity: 1; transform: scale(1); }
                    50% { opacity: 0.4; transform: scale(0.85); }
                }
                @keyframes tvSpin {
                    from { transform: rotate(0deg); }
                    to { transform: rotate(360deg); }
                }
                .tv-surface {
                    background: var(--tv-surface);
                    border: 1px solid var(--tv-border);
                    border-radius: 14px;
                    box-shadow: var(--tv-shadow);
                }
                .tv-btn {
                    background: var(--tv-pill-bg);
                    color: var(--tv-text-secondary);
                    border: 1px solid var(--tv-border-strong);
                    border-radius: 9px;
                    padding: 7px 12px;
                    cursor: pointer;
                    font-size: 12px;
                    font-weight: 600;
                    display: inline-flex;
                    align-items: center;
                    gap: 6px;
                    transition: all 150ms ease;
                }
                .tv-btn:hover {
                    color: var(--tv-text);
                    border-color: var(--tv-today-border);
                }
                .tv-table-row {
                    border-bottom: 1px solid var(--tv-row-border);
                    transition: background 120ms ease;
                }
                .tv-table-row:last-child {
                    border-bottom: none;
                }
                .tv-table-row:hover {
                    background: var(--tv-row-hover);
                }
            `}</style>

            {/* ─── MODERN TOP BAR ─── */}
            <header
                className="tv-surface"
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '16px',
                    padding: '12px 18px',
                    marginBottom: '16px',
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <img
                        src="/logo-full.png"
                        alt="ZERO TV Ekran Değişim Servisi"
                        style={{
                            height: '38px',
                            objectFit: 'contain',
                            filter: theme === 'light' ? 'brightness(0.18)' : 'none',
                        }}
                    />
                    <div style={{ width: '1px', height: '28px', background: 'var(--tv-border-strong)' }} />
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                            <span
                                style={{
                                    width: '7px',
                                    height: '7px',
                                    borderRadius: '50%',
                                    background: '#10B981',
                                    boxShadow: '0 0 8px rgba(16, 185, 129, 0.7)',
                                    animation: 'tvLivePulse 2.2s ease-in-out infinite',
                                }}
                            />
                            <span style={{ fontSize: '10.5px', fontWeight: 600, color: 'var(--tv-text-faint)', textTransform: 'uppercase', letterSpacing: '0.09em' }}>
                                Canlı Atölye Ekranı
                            </span>
                        </div>
                        <h1 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--tv-text)', margin: '1px 0 0', letterSpacing: '-0.02em' }}>
                            Cihaz Takip & Nöbet Paneli
                        </h1>
                    </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginLeft: 'auto', flexWrap: 'wrap' }}>
                    <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '11px', color: 'var(--tv-text-faint)', fontWeight: 500 }}>{todayFormatted}</div>
                        <div
                            style={{
                                fontSize: '21px',
                                fontWeight: 700,
                                color: 'var(--tv-text)',
                                fontVariantNumeric: 'tabular-nums',
                                letterSpacing: '0.04em',
                                lineHeight: 1.15,
                            }}
                        >
                            {timeStr || '--:--:--'}
                        </div>
                    </div>

                    <div style={{ width: '1px', height: '28px', background: 'var(--tv-border-strong)' }} />

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <button
                            className="tv-btn"
                            onClick={toggleTheme}
                            title={theme === 'light' ? 'Koyu Moda Geç' : 'Aydınlık Moda Geç'}
                        >
                            {theme === 'light' ? (
                                <>
                                    <Moon size={14} strokeWidth={2} />
                                    <span>Koyu Mod</span>
                                </>
                            ) : (
                                <>
                                    <Sun size={14} strokeWidth={2} style={{ color: '#FBBF24' }} />
                                    <span>Aydınlık Mod</span>
                                </>
                            )}
                        </button>

                        <button className="tv-btn" onClick={() => loadData(true)} title="Verileri Yenile">
                            <RefreshCw
                                size={14}
                                strokeWidth={2}
                                style={{ animation: isRefreshing ? 'tvSpin 0.6s linear infinite' : 'none' }}
                            />
                            <span>Yenile</span>
                        </button>

                        <button
                            className="tv-btn"
                            onClick={toggleFullscreen}
                            style={{
                                background: isFullscreen ? 'rgba(244, 63, 94, 0.14)' : 'rgba(14, 165, 233, 0.12)',
                                borderColor: isFullscreen ? 'rgba(244, 63, 94, 0.35)' : 'rgba(14, 165, 233, 0.3)',
                                color: isFullscreen ? 'var(--tv-accent-rose)' : 'var(--tv-accent-sky)',
                            }}
                        >
                            {isFullscreen ? <Minimize2 size={14} strokeWidth={2} /> : <Maximize2 size={14} strokeWidth={2} />}
                            <span>{isFullscreen ? 'Çıkış' : 'Tam Ekran'}</span>
                        </button>
                    </div>
                </div>
            </header>

            {/* ─── MAIN WORKSPACE GRID ─── */}
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(0, 1fr) 290px',
                    gap: '16px',
                    width: '100%',
                    boxSizing: 'border-box',
                }}
            >
                {/* LEFT COLUMN: Two Clean Data Tables */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', minWidth: 0 }}>
                    {/* 1. BEKLEYEN CİHAZLAR */}
                    <div className="tv-surface" style={{ overflow: 'hidden' }}>
                        <div
                            style={{
                                padding: '12px 16px',
                                borderBottom: '1px solid var(--tv-border)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <div
                                    style={{
                                        width: '28px',
                                        height: '28px',
                                        borderRadius: '8px',
                                        background: 'rgba(14, 165, 233, 0.12)',
                                        border: '1px solid rgba(14, 165, 233, 0.25)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: 'var(--tv-accent-sky)',
                                    }}
                                >
                                    <Clock size={15} strokeWidth={2} />
                                </div>
                                <h2 style={{ fontSize: '14px', fontWeight: 700, color: 'var(--tv-text)', margin: 0, letterSpacing: '-0.01em' }}>
                                    Tamir Bekleyen Cihazlar
                                </h2>
                                <span
                                    style={{
                                        background: 'rgba(14, 165, 233, 0.14)',
                                        color: 'var(--tv-accent-sky)',
                                        padding: '2px 9px',
                                        borderRadius: '999px',
                                        fontSize: '11.5px',
                                        fontWeight: 700,
                                        fontVariantNumeric: 'tabular-nums',
                                    }}
                                >
                                    {data?.waitingCount || 0}
                                </span>
                            </div>
                            <span style={{ fontSize: '11px', color: 'var(--tv-text-faint)', fontWeight: 500 }}>
                                Öncelik ve geliş sırasına göre
                            </span>
                        </div>

                        <div style={{ overflowX: 'auto', width: '100%' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12px' }}>
                                <thead>
                                    <tr style={{ background: 'var(--tv-thead-bg)', color: 'var(--tv-text-faint)', textTransform: 'uppercase', fontSize: '10px', letterSpacing: '0.07em', borderBottom: '1px solid var(--tv-border)' }}>
                                        <th style={{ padding: '9px 12px', fontWeight: 600 }}>Öncelik</th>
                                        <th style={{ padding: '9px 10px', fontWeight: 600 }}>Fiş No</th>
                                        <th style={{ padding: '9px 10px', fontWeight: 600 }}>Tür</th>
                                        <th style={{ padding: '9px 10px', fontWeight: 600 }}>Müşteri</th>
                                        <th style={{ padding: '9px 10px', fontWeight: 600 }}>Cihaz</th>
                                        <th style={{ padding: '9px 10px', fontWeight: 600 }}>İşlem</th>
                                        <th style={{ padding: '9px 10px', fontWeight: 600 }}>Durum</th>
                                        <th style={{ padding: '9px 12px', fontWeight: 600, textAlign: 'right' }}>Geliş</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {(!data?.waitingTickets || data.waitingTickets.length === 0) ? (
                                        <tr>
                                            <td colSpan={8} style={{ padding: '24px', textAlign: 'center', color: 'var(--tv-text-faint)', fontSize: '12.5px' }}>
                                                Şu an tamir bekleyen cihaz bulunmuyor.
                                            </td>
                                        </tr>
                                    ) : (
                                        data.waitingTickets.map((t: any) => {
                                            const customerName = t.customer?.name || t.repairer?.name || 'Müşteri';
                                            const isRepairer = t.customerType === 'REPAIRER';
                                            const isUrgent = t.priority === 'URGENT';
                                            const isPriority = t.priority === 'PRIORITY';
                                            const statusColor = STATUS_COLORS[t.status as keyof typeof STATUS_COLORS] || '#94A3B8';

                                            return (
                                                <tr key={t.id} className="tv-table-row">
                                                    <td style={{ padding: '9px 12px', whiteSpace: 'nowrap' }}>
                                                        <span
                                                            style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '5px',
                                                                fontSize: '11px',
                                                                fontWeight: 600,
                                                                color: isUrgent ? 'var(--tv-accent-rose)' : isPriority ? 'var(--tv-accent-amber)' : 'var(--tv-text-muted)',
                                                            }}
                                                        >
                                                            <span
                                                                style={{
                                                                    width: '6px',
                                                                    height: '6px',
                                                                    borderRadius: '50%',
                                                                    background: isUrgent ? '#F43F5E' : isPriority ? '#F59E0B' : '#94A3B8',
                                                                }}
                                                            />
                                                            {isUrgent ? 'Acil' : isPriority ? 'Öncelikli' : 'Normal'}
                                                        </span>
                                                    </td>

                                                    <td style={{ padding: '9px 10px', fontWeight: 700, color: 'var(--tv-text)', fontVariantNumeric: 'tabular-nums', fontFamily: 'ui-monospace, SFMono-Regular, monospace', fontSize: '12px', whiteSpace: 'nowrap' }}>
                                                        {t.ticketNo}
                                                    </td>

                                                    <td style={{ padding: '9px 10px', whiteSpace: 'nowrap' }}>
                                                        <span
                                                            style={{
                                                                fontSize: '10.5px',
                                                                fontWeight: 600,
                                                                padding: '2px 7px',
                                                                borderRadius: '5px',
                                                                background: isRepairer ? 'rgba(245, 158, 11, 0.13)' : 'rgba(14, 165, 233, 0.12)',
                                                                color: isRepairer ? 'var(--tv-accent-amber)' : 'var(--tv-accent-sky)',
                                                            }}
                                                        >
                                                            {isRepairer ? 'Tamirci' : 'Müşteri'}
                                                        </span>
                                                    </td>

                                                    <td style={{ padding: '9px 10px', fontWeight: 600, color: 'var(--tv-text)', maxWidth: '140px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={customerName}>
                                                        {customerName}
                                                    </td>

                                                    <td style={{ padding: '9px 10px', color: 'var(--tv-text-secondary)', maxWidth: '140px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                        <span style={{ fontWeight: 600, color: 'var(--tv-text)' }}>{t.brand?.name || '-'}</span>{' '}
                                                        <span style={{ color: 'var(--tv-text-muted)', fontSize: '11.5px' }}>{t.model}</span>
                                                    </td>

                                                    <td style={{ padding: '9px 10px', fontWeight: 600, color: 'var(--tv-accent-sky)', maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={t.operationLabel}>
                                                        {t.operationLabel || 'Tamir'}
                                                    </td>

                                                    <td style={{ padding: '9px 10px', whiteSpace: 'nowrap' }}>
                                                        <span
                                                            style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '5px',
                                                                padding: '2px 8px',
                                                                borderRadius: '999px',
                                                                background: 'var(--tv-pill-bg)',
                                                                border: '1px solid var(--tv-border)',
                                                                color: 'var(--tv-text-secondary)',
                                                                fontSize: '10.5px',
                                                                fontWeight: 600,
                                                            }}
                                                        >
                                                            <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: statusColor }} />
                                                            {STATUS_LABELS[t.status as keyof typeof STATUS_LABELS] || t.status}
                                                        </span>
                                                    </td>

                                                    <td style={{ padding: '9px 12px', textAlign: 'right', color: 'var(--tv-text-muted)', fontWeight: 600, fontVariantNumeric: 'tabular-nums', fontSize: '11.5px', whiteSpace: 'nowrap' }}>
                                                        {formatDate(t.createdAt).slice(0, 5)}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* 2. YAPILAN CİHAZLAR */}
                    <div className="tv-surface" style={{ overflow: 'hidden' }}>
                        <div
                            style={{
                                padding: '12px 16px',
                                borderBottom: '1px solid var(--tv-border)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <div
                                    style={{
                                        width: '28px',
                                        height: '28px',
                                        borderRadius: '8px',
                                        background: 'rgba(16, 185, 129, 0.12)',
                                        border: '1px solid rgba(16, 185, 129, 0.25)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: 'var(--tv-accent-emerald)',
                                    }}
                                >
                                    <CheckCircle2 size={15} strokeWidth={2} />
                                </div>
                                <h2 style={{ fontSize: '14px', fontWeight: 700, color: 'var(--tv-text)', margin: 0, letterSpacing: '-0.01em' }}>
                                    Bugün Tamamlanan Cihazlar
                                </h2>
                                <span
                                    style={{
                                        background: 'rgba(16, 185, 129, 0.14)',
                                        color: 'var(--tv-accent-emerald)',
                                        padding: '2px 9px',
                                        borderRadius: '999px',
                                        fontSize: '11.5px',
                                        fontWeight: 700,
                                        fontVariantNumeric: 'tabular-nums',
                                    }}
                                >
                                    {data?.todayCompletedCount || 0}
                                </span>
                            </div>
                            <span style={{ fontSize: '11px', color: 'var(--tv-text-faint)', fontWeight: 500 }}>
                                Bugüne ait atölye işlemleri
                            </span>
                        </div>

                        <div style={{ overflowX: 'auto', width: '100%' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12px' }}>
                                <thead>
                                    <tr style={{ background: 'var(--tv-thead-bg)', color: 'var(--tv-text-faint)', textTransform: 'uppercase', fontSize: '10px', letterSpacing: '0.07em', borderBottom: '1px solid var(--tv-border)' }}>
                                        <th style={{ padding: '9px 12px', fontWeight: 600 }}>Saat</th>
                                        <th style={{ padding: '9px 10px', fontWeight: 600 }}>Fiş No</th>
                                        <th style={{ padding: '9px 10px', fontWeight: 600 }}>Teknisyen</th>
                                        <th style={{ padding: '9px 10px', fontWeight: 600 }}>Yapılan İşlem</th>
                                        <th style={{ padding: '9px 10px', fontWeight: 600 }}>Müşteri</th>
                                        <th style={{ padding: '9px 10px', fontWeight: 600 }}>Cihaz</th>
                                        <th style={{ padding: '9px 12px', fontWeight: 600, textAlign: 'right' }}>Durum</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {(!data?.completedTicketsToday || data.completedTicketsToday.length === 0) ? (
                                        <tr>
                                            <td colSpan={7} style={{ padding: '24px', textAlign: 'center', color: 'var(--tv-text-faint)', fontSize: '12.5px' }}>
                                                Bugün henüz tamamlanan cihaz bulunmuyor.
                                            </td>
                                        </tr>
                                    ) : (
                                        data.completedTicketsToday.map((t) => {
                                            const customerName = t.customer?.name || t.repairer?.name || 'Müşteri';
                                            const timeFormatted = new Date(t.completedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
                                            const opLabel = REQUEST_TYPE_LABELS[t.lastOperationLabel as keyof typeof REQUEST_TYPE_LABELS] || t.lastOperationLabel;

                                            return (
                                                <tr key={t.id} className="tv-table-row">
                                                    <td style={{ padding: '9px 12px', color: 'var(--tv-text-muted)', fontVariantNumeric: 'tabular-nums', fontSize: '11.5px', whiteSpace: 'nowrap' }}>
                                                        {timeFormatted}
                                                    </td>
                                                    <td style={{ padding: '9px 10px', fontWeight: 700, color: 'var(--tv-text)', fontFamily: 'ui-monospace, SFMono-Regular, monospace', fontSize: '12px', whiteSpace: 'nowrap' }}>
                                                        {t.ticketNo}
                                                    </td>
                                                    <td style={{ padding: '9px 10px', fontWeight: 600, color: 'var(--tv-text)', whiteSpace: 'nowrap' }}>
                                                        {t.technicianName}
                                                    </td>
                                                    <td style={{ padding: '9px 10px', fontWeight: 600, color: 'var(--tv-accent-sky)', maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={opLabel}>
                                                        {opLabel}
                                                    </td>
                                                    <td style={{ padding: '9px 10px', fontWeight: 500, color: 'var(--tv-text-secondary)', maxWidth: '130px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={customerName}>
                                                        {customerName}
                                                    </td>
                                                    <td style={{ padding: '9px 10px', color: 'var(--tv-text-muted)', maxWidth: '130px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                        {[t.brand?.name, t.model].filter(Boolean).join(' ') || '-'}
                                                    </td>
                                                    <td style={{ padding: '9px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                        <span
                                                            style={{
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '4px',
                                                                background: 'rgba(16, 185, 129, 0.13)',
                                                                color: 'var(--tv-accent-emerald)',
                                                                padding: '2px 8px',
                                                                borderRadius: '999px',
                                                                fontWeight: 600,
                                                                fontSize: '10.5px',
                                                            }}
                                                        >
                                                            Tamamlandı
                                                        </span>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                {/* RIGHT COLUMN: Minimalist KPI Cards */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', width: '100%', minWidth: 0 }}>
                    {/* KPI 1: Completed Today */}
                    <div className="tv-surface" style={{ padding: '18px 18px 16px', position: 'relative', overflow: 'hidden' }}>
                        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '2.5px', background: 'linear-gradient(90deg, #10B981, rgba(16,185,129,0.1))' }} />
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                            <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--tv-text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                                Bugün Tamamlanan
                            </span>
                            <CheckCircle2 size={16} style={{ color: '#10B981' }} strokeWidth={2} />
                        </div>
                        <div style={{ fontSize: '44px', fontWeight: 800, color: 'var(--tv-text)', lineHeight: 1, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.03em' }}>
                            {data?.todayCompletedCount || 0}
                        </div>
                    </div>

                    {/* KPI 2: Open Tickets */}
                    <div className="tv-surface" style={{ padding: '18px', position: 'relative', overflow: 'hidden' }}>
                        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '2.5px', background: 'linear-gradient(90deg, #0EA5E9, rgba(14,165,233,0.1))' }} />
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                            <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--tv-text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                                Açık Fişler
                            </span>
                            <MonitorPlay size={16} style={{ color: '#0EA5E9' }} strokeWidth={2} />
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                            <div style={{ background: 'var(--tv-card)', border: '1px solid var(--tv-border)', borderRadius: '10px', padding: '12px 10px' }}>
                                <div style={{ fontSize: '10.5px', color: 'var(--tv-text-faint)', fontWeight: 600, marginBottom: '4px' }}>Müşteri</div>
                                <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--tv-accent-sky)', fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>
                                    {data?.waitingCustomerCount || 0}
                                </div>
                            </div>
                            <div style={{ background: 'var(--tv-card)', border: '1px solid var(--tv-border)', borderRadius: '10px', padding: '12px 10px' }}>
                                <div style={{ fontSize: '10.5px', color: 'var(--tv-text-faint)', fontWeight: 600, marginBottom: '4px' }}>Tamirci</div>
                                <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--tv-accent-amber)', fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>
                                    {data?.waitingRepairerCount || 0}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* KPI 3: Technician Performance */}
                    <div className="tv-surface" style={{ padding: '16px 18px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                            <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--tv-text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                                Teknisyen Performansı
                            </span>
                            <Wrench size={15} style={{ color: 'var(--tv-text-faint)' }} strokeWidth={2} />
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                            {(!data?.technicianStats || data.technicianStats.length === 0) ? (
                                <div style={{ fontSize: '12px', color: 'var(--tv-text-faint)', textAlign: 'center', padding: '8px 0' }}>
                                    Teknisyen tanımı bulunmuyor.
                                </div>
                            ) : (
                                data.technicianStats.map((tech) => {
                                    const pct = Math.round((tech.completedCount / maxTechCount) * 100);
                                    return (
                                        <div key={tech.id} style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12.5px' }}>
                                                <span style={{ fontWeight: 600, color: 'var(--tv-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    {tech.name}
                                                </span>
                                                <span
                                                    style={{
                                                        fontWeight: 700,
                                                        fontVariantNumeric: 'tabular-nums',
                                                        color: tech.completedCount > 0 ? 'var(--tv-accent-emerald)' : 'var(--tv-text-faint)',
                                                    }}
                                                >
                                                    {tech.completedCount}
                                                </span>
                                            </div>
                                            <div style={{ height: '4px', width: '100%', borderRadius: '999px', background: 'var(--tv-bar-track)', overflow: 'hidden' }}>
                                                <div
                                                    style={{
                                                        height: '100%',
                                                        width: `${tech.completedCount > 0 ? Math.max(pct, 10) : 0}%`,
                                                        borderRadius: '999px',
                                                        background: 'linear-gradient(90deg, #10B981, #0EA5E9)',
                                                        transition: 'width 400ms ease',
                                                    }}
                                                />
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* ─── BOTTOM SECTION: Modern Service & Cleaning Duty Board ─── */}
            <DutySchedulePanel />
        </div>
    );
}
