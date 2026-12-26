'use client';

import { Eye } from 'lucide-react';

export function ReadOnlyBanner({ moduleLabel }: { moduleLabel?: string }) {
    return (
        <div
            style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '10px 14px',
                marginBottom: '14px',
                borderRadius: '10px',
                background: 'rgba(14, 165, 233, 0.1)',
                border: '1px solid rgba(14, 165, 233, 0.28)',
                color: 'var(--text-primary)',
                fontSize: '13px',
                lineHeight: 1.45,
            }}
        >
            <Eye size={16} style={{ color: '#0ea5e9', flexShrink: 0 }} />
            <span>
                <strong style={{ color: '#0284c7' }}>Sadece Görüntüleme Modu:</strong>{' '}
                {moduleLabel
                    ? `${moduleLabel} sayfasında yalnızca inceleme ve arama yapabilirsiniz.`
                    : 'Bu sayfada yalnızca inceleme ve arama yapabilirsiniz.'}{' '}
                Ekleme, düzenleme ve silme işlemleri kapalıdır.
            </span>
        </div>
    );
}
