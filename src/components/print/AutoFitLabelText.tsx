'use client';

import React, { useLayoutEffect, useRef, useEffect } from 'react';

export interface AutoFitLabelTextProps {
    html: string;
    rawContent?: string;
    boxWidth: number;
    boxHeight: number;
    baseFontSize: number;
    fontFamily?: string;
    fontWeight?: string | number;
    lineHeight?: number;
    textAlign?: 'left' | 'center' | 'right' | 'justify';
    color?: string;
    backgroundColor?: string;
    padding?: number;
    minFontSize?: number;
    isVariable?: boolean;
    extraStyle?: React.CSSProperties;
}

/**
 * Automatically shrinks text inside label (roll) elements so rendered values
 * never overflow outside their box or outside the physical label dimensions.
 *
 * Three automatic layout modes:
 * 1. Single-line display box (box cannot hold 2 lines at baseFontSize, e.g. {{model}}):
 *    Keeps text on 1 crisp line and binary-searches fontSize down until it fits width & height.
 * 2. Template multi-row list (rawContent contains explicit '\n', e.g. Müşteri/Tarih/Fiş No block):
 *    Shrinks each overflowing row horizontally so it never wraps into neighboring elements,
 *    and scales vertically if the full list exceeds boxHeight.
 * 3. Multi-line wrapping box (e.g. {{deviceCondition}} or {{customerAddress}}):
 *    Wraps naturally across lines and shrinks fontSize (and lineHeight if needed) until
 *    the entire wrapped text fits inside boxWidth x boxHeight.
 */
export default function AutoFitLabelText({
    html,
    rawContent,
    boxWidth,
    boxHeight,
    baseFontSize,
    fontFamily = 'sans-serif',
    fontWeight = 'normal',
    lineHeight = 1.4,
    textAlign = 'left',
    color = '#000000',
    backgroundColor = 'transparent',
    padding = 4,
    minFontSize = 7,
    isVariable = false,
    extraStyle,
}: AutoFitLabelTextProps) {
    const containerRef = useRef<HTMLDivElement>(null);

    const hasTemplateNewlines = (rawContent || '').includes('\n');
    const availW = Math.max(12, boxWidth - padding * 2);
    const availH = Math.max(10, boxHeight - padding * 2);

    const mode: 'single' | 'rows' | 'wrap' = hasTemplateNewlines
        ? 'rows'
        : availH < baseFontSize * Math.max(lineHeight, 1.1) * 1.65
        ? 'single'
        : 'wrap';

    const lines = mode === 'rows' ? html.split('\n') : [];

    const fitText = () => {
        const container = containerRef.current;
        if (!container) return;

        const maxW = Math.max(12, container.clientWidth - padding * 2);
        const maxH = Math.max(10, container.clientHeight - padding * 2);
        const effectiveMin = Math.min(minFontSize, baseFontSize);

        if (mode === 'single') {
            const inner = container.firstElementChild as HTMLElement | null;
            if (!inner) return;

            inner.style.whiteSpace = 'pre';
            inner.style.lineHeight = '1.08';

            // Quick check at baseFontSize
            inner.style.fontSize = `${baseFontSize}px`;
            if (inner.scrollWidth <= maxW + 0.5 && inner.scrollHeight <= maxH + 2) {
                return;
            }

            let lo = effectiveMin;
            let hi = baseFontSize;
            let best = effectiveMin;

            for (let i = 0; i < 12; i++) {
                const mid = (lo + hi) / 2;
                inner.style.fontSize = `${mid}px`;
                const fitsW = inner.scrollWidth <= maxW + 0.5;
                const fitsH = inner.scrollHeight <= maxH + 2;
                if (fitsW && fitsH) {
                    best = mid;
                    lo = mid;
                } else {
                    hi = mid;
                }
            }

            inner.style.fontSize = `${Math.floor(best * 2) / 2}px`;
            return;
        }

        if (mode === 'rows') {
            const rowNodes = Array.from(
                container.querySelectorAll<HTMLElement>('[data-autofit-row="true"]')
            );
            if (rowNodes.length === 0) return;

            const naturalRowHeight = baseFontSize * lineHeight;
            const totalNaturalHeight = rowNodes.length * naturalRowHeight;
            const vScale = totalNaturalHeight > maxH + 1 ? maxH / totalNaturalHeight : 1;
            const rowHeightPx = naturalRowHeight * vScale;
            const maxRowFont = Math.max(effectiveMin, baseFontSize * vScale);

            for (const row of rowNodes) {
                row.style.height = `${rowHeightPx}px`;
                row.style.lineHeight = `${rowHeightPx}px`;
                row.style.whiteSpace = 'pre';
                row.style.fontSize = `${maxRowFont}px`;

                if (row.scrollWidth <= maxW + 0.5) {
                    continue;
                }

                let lo = effectiveMin;
                let hi = maxRowFont;
                let best = effectiveMin;

                for (let i = 0; i < 12; i++) {
                    const mid = (lo + hi) / 2;
                    row.style.fontSize = `${mid}px`;
                    if (row.scrollWidth <= maxW + 0.5) {
                        best = mid;
                        lo = mid;
                    } else {
                        hi = mid;
                    }
                }

                row.style.fontSize = `${Math.floor(best * 2) / 2}px`;

                // Extreme fallback: if still wider at minFontSize, allow wrapping inside row
                if (row.scrollWidth > maxW + 1) {
                    row.style.whiteSpace = 'pre-wrap';
                    row.style.wordBreak = 'break-word';
                    row.style.lineHeight = '1.15';
                    row.style.height = 'auto';
                }
            }
            return;
        }

        // Mode 3: Multi-line wrapping box (e.g. deviceCondition, customerAddress)
        const inner = container.firstElementChild as HTMLElement | null;
        if (!inner) return;

        inner.style.whiteSpace = 'pre-wrap';
        inner.style.overflowWrap = 'break-word';
        inner.style.wordBreak = 'break-word';
        inner.style.fontSize = `${baseFontSize}px`;
        inner.style.lineHeight = String(lineHeight);

        if (inner.scrollHeight <= maxH + 1 && inner.scrollWidth <= maxW + 1) {
            return;
        }

        // First try slightly tighter lineHeight when shrinking
        let lo = effectiveMin;
        let hi = baseFontSize;
        let best = effectiveMin;

        for (let i = 0; i < 12; i++) {
            const mid = (lo + hi) / 2;
            const ratio = baseFontSize > 0 ? mid / baseFontSize : 1;
            const adjustedLH = Math.max(1.12, Math.min(lineHeight, 1.12 + (lineHeight - 1.12) * ratio));
            inner.style.fontSize = `${mid}px`;
            inner.style.lineHeight = String(adjustedLH);

            if (inner.scrollHeight <= maxH + 1 && inner.scrollWidth <= maxW + 1) {
                best = mid;
                lo = mid;
            } else {
                hi = mid;
            }
        }

        const finalSize = Math.floor(best * 2) / 2;
        const finalRatio = baseFontSize > 0 ? finalSize / baseFontSize : 1;
        const finalLH = Math.max(1.12, Math.min(lineHeight, 1.12 + (lineHeight - 1.12) * finalRatio));
        inner.style.fontSize = `${finalSize}px`;
        inner.style.lineHeight = String(finalLH);
    };

    useLayoutEffect(() => {
        fitText();
    }, [html, rawContent, boxWidth, boxHeight, baseFontSize, fontFamily, fontWeight, lineHeight, textAlign, padding, minFontSize]);

    useEffect(() => {
        let cancelled = false;
        if (typeof document !== 'undefined' && document.fonts?.ready) {
            document.fonts.ready.then(() => {
                if (!cancelled) fitText();
            });
        }
        return () => {
            cancelled = true;
        };
    }, [html, boxWidth, boxHeight, baseFontSize]);

    const justifyContent =
        textAlign === 'center' ? 'center' : textAlign === 'right' ? 'flex-end' : 'flex-start';

    const baseContainerStyle: React.CSSProperties = {
        width: '100%',
        height: '100%',
        padding: `${padding}px`,
        boxSizing: 'border-box',
        overflow: 'hidden',
        fontFamily,
        fontWeight: isVariable ? (fontWeight === 'normal' ? 700 : fontWeight) : fontWeight,
        color,
        backgroundColor,
        textAlign,
        WebkitPrintColorAdjust: 'exact',
        printColorAdjust: 'exact',
        ...extraStyle,
    };

    if (mode === 'single') {
        return (
            <div
                ref={containerRef}
                style={{
                    ...baseContainerStyle,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent,
                }}
            >
                <span
                    style={{
                        display: 'inline-block',
                        flexShrink: 0,
                        fontSize: `${baseFontSize}px`,
                        lineHeight: 1.08,
                        whiteSpace: 'pre',
                    }}
                    dangerouslySetInnerHTML={{ __html: html }}
                />
            </div>
        );
    }

    if (mode === 'rows') {
        return (
            <div ref={containerRef} style={baseContainerStyle}>
                {lines.map((lineHtml, idx) => (
                    <div
                        key={idx}
                        data-autofit-row="true"
                        style={{
                            fontSize: `${baseFontSize}px`,
                            height: `${baseFontSize * lineHeight}px`,
                            lineHeight: `${baseFontSize * lineHeight}px`,
                            whiteSpace: 'pre',
                            textAlign,
                            overflow: 'hidden',
                        }}
                        dangerouslySetInnerHTML={{ __html: lineHtml || '&nbsp;' }}
                    />
                ))}
            </div>
        );
    }

    return (
        <div ref={containerRef} style={baseContainerStyle}>
            <div
                style={{
                    width: '100%',
                    fontSize: `${baseFontSize}px`,
                    lineHeight,
                    whiteSpace: 'pre-wrap',
                    overflowWrap: 'break-word',
                    wordBreak: 'break-word',
                }}
                dangerouslySetInnerHTML={{ __html: html }}
            />
        </div>
    );
}
