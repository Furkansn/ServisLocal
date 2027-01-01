'use client';

import React, { useLayoutEffect, useRef, useEffect, useState, useCallback } from 'react';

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
 * Uses React state synchronized in useLayoutEffect (plus ResizeObserver,
 * document.fonts.ready, and beforeprint) so parent re-renders never reset
 * the fitted font size back to baseFontSize.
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
    minFontSize = 6,
    isVariable = false,
    extraStyle,
}: AutoFitLabelTextProps) {
    const containerRef = useRef<HTMLDivElement>(null);

    const hasTemplateNewlines = (rawContent || '').includes('\n');
    const availHProp = Math.max(10, boxHeight - padding * 2);

    const mode: 'single' | 'rows' | 'wrap' = hasTemplateNewlines
        ? 'rows'
        : availHProp < baseFontSize * Math.max(lineHeight, 1.1) * 1.65
        ? 'single'
        : 'wrap';

    const lines = mode === 'rows' ? html.split('\n') : [];

    // Persisted fitted styles so re-renders never revert DOM fontSize
    const [singleFontSize, setSingleFontSize] = useState<number>(baseFontSize);
    const [wrapStyle, setWrapStyle] = useState<{ fontSize: number; lineHeight: number }>({
        fontSize: baseFontSize,
        lineHeight,
    });
    const [rowsStyle, setRowsStyle] = useState<{
        rowHeight: number;
        fontSizes: number[];
        wrapFlags: boolean[];
    }>({
        rowHeight: baseFontSize * lineHeight,
        fontSizes: lines.map(() => baseFontSize),
        wrapFlags: lines.map(() => false),
    });

    const fitText = useCallback(() => {
        const container = containerRef.current;
        if (!container) return;

        // Fall back to explicit boxWidth/boxHeight if clientWidth is 0 (e.g. hidden container)
        const measuredW = container.clientWidth > 4 ? container.clientWidth : boxWidth;
        const measuredH = container.clientHeight > 4 ? container.clientHeight : boxHeight;
        const maxW = Math.max(12, measuredW - padding * 2);
        const maxH = Math.max(10, measuredH - padding * 2);
        const effectiveMin = Math.min(minFontSize, baseFontSize);

        if (mode === 'single') {
            const inner = container.firstElementChild as HTMLElement | null;
            if (!inner) return;

            const singleMaxW = Math.max(12, maxW - 2);
            inner.style.whiteSpace = 'pre';
            inner.style.lineHeight = '1.08';

            // Quick check at baseFontSize
            inner.style.fontSize = `${baseFontSize}px`;
            if (inner.scrollWidth <= singleMaxW && inner.scrollHeight <= maxH + 2) {
                setSingleFontSize((prev) => (Math.abs(prev - baseFontSize) > 0.2 ? baseFontSize : prev));
                return;
            }

            let lo = effectiveMin;
            let hi = baseFontSize;
            let best = effectiveMin;

            for (let i = 0; i < 14; i++) {
                const mid = (lo + hi) / 2;
                inner.style.fontSize = `${mid}px`;
                const fitsW = inner.scrollWidth <= singleMaxW;
                const fitsH = inner.scrollHeight <= maxH + 2;
                if (fitsW && fitsH) {
                    best = mid;
                    lo = mid;
                } else {
                    hi = mid;
                }
            }

            const finalSize = Math.max(effectiveMin, Math.floor(best * 2) / 2);
            inner.style.fontSize = `${finalSize}px`;
            setSingleFontSize((prev) => (Math.abs(prev - finalSize) > 0.2 ? finalSize : prev));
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
            const rowMaxW = Math.max(12, maxW - 2);

            const nextFontSizes: number[] = [];
            const nextWrapFlags: boolean[] = [];

            for (const row of rowNodes) {
                const span = row.querySelector<HTMLElement>('[data-autofit-row-text="true"]');
                if (!span) continue;

                row.style.height = `${rowHeightPx}px`;
                row.style.lineHeight = `${rowHeightPx}px`;
                span.style.display = 'inline-block';
                span.style.whiteSpace = 'pre';
                span.style.fontSize = `${maxRowFont}px`;

                // Measure true intrinsic text width on the inline-block span (NOT the block div!)
                if (span.scrollWidth <= rowMaxW) {
                    nextFontSizes.push(maxRowFont);
                    nextWrapFlags.push(false);
                    continue;
                }

                let lo = effectiveMin;
                let hi = maxRowFont;
                let best = effectiveMin;

                for (let i = 0; i < 14; i++) {
                    const mid = (lo + hi) / 2;
                    span.style.fontSize = `${mid}px`;
                    if (span.scrollWidth <= rowMaxW) {
                        best = mid;
                        lo = mid;
                    } else {
                        hi = mid;
                    }
                }

                const finalSize = Math.max(effectiveMin, Math.floor(best * 2) / 2);
                span.style.fontSize = `${finalSize}px`;

                const stillOverflows = span.scrollWidth > rowMaxW + 1;
                if (stillOverflows) {
                    span.style.display = 'block';
                    span.style.whiteSpace = 'pre-wrap';
                    span.style.wordBreak = 'break-word';
                    row.style.lineHeight = '1.15';
                    row.style.height = 'auto';
                }

                nextFontSizes.push(finalSize);
                nextWrapFlags.push(stillOverflows);
            }

            setRowsStyle((prev) => {
                const sameLen = prev.fontSizes.length === nextFontSizes.length;
                const same =
                    sameLen &&
                    Math.abs(prev.rowHeight - rowHeightPx) < 0.2 &&
                    prev.fontSizes.every((v, i) => Math.abs(v - nextFontSizes[i]) < 0.2) &&
                    prev.wrapFlags.every((v, i) => v === nextWrapFlags[i]);
                return same ? prev : { rowHeight: rowHeightPx, fontSizes: nextFontSizes, wrapFlags: nextWrapFlags };
            });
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

        const wrapMaxW = inner.clientWidth > 4 ? inner.clientWidth : maxW;
        if (inner.scrollHeight <= maxH + 1 && inner.scrollWidth <= wrapMaxW + 1) {
            setWrapStyle((prev) =>
                Math.abs(prev.fontSize - baseFontSize) < 0.2 && Math.abs(prev.lineHeight - lineHeight) < 0.02
                    ? prev
                    : { fontSize: baseFontSize, lineHeight }
            );
            return;
        }

        let lo = effectiveMin;
        let hi = baseFontSize;
        let best = effectiveMin;

        for (let i = 0; i < 14; i++) {
            const mid = (lo + hi) / 2;
            const ratio = baseFontSize > 0 ? mid / baseFontSize : 1;
            const adjustedLH = Math.max(1.1, Math.min(lineHeight, 1.1 + (lineHeight - 1.1) * ratio));
            inner.style.fontSize = `${mid}px`;
            inner.style.lineHeight = String(adjustedLH);

            if (inner.scrollHeight <= maxH + 1 && inner.scrollWidth <= wrapMaxW + 1) {
                best = mid;
                lo = mid;
            } else {
                hi = mid;
            }
        }

        const finalSize = Math.max(effectiveMin, Math.floor(best * 2) / 2);
        const finalRatio = baseFontSize > 0 ? finalSize / baseFontSize : 1;
        const finalLH = Math.round(Math.max(1.1, Math.min(lineHeight, 1.1 + (lineHeight - 1.1) * finalRatio)) * 100) / 100;
        inner.style.fontSize = `${finalSize}px`;
        inner.style.lineHeight = String(finalLH);

        setWrapStyle((prev) =>
            Math.abs(prev.fontSize - finalSize) < 0.2 && Math.abs(prev.lineHeight - finalLH) < 0.02
                ? prev
                : { fontSize: finalSize, lineHeight: finalLH }
        );
    }, [mode, boxWidth, boxHeight, baseFontSize, lineHeight, padding, minFontSize]);

    useLayoutEffect(() => {
        fitText();
    }, [fitText, html, rawContent, fontFamily, fontWeight, textAlign]);

    useEffect(() => {
        let cancelled = false;
        const runFit = () => {
            if (!cancelled) fitText();
        };

        if (typeof document !== 'undefined' && document.fonts?.ready) {
            document.fonts.ready.then(runFit).catch(() => {});
        }

        let ro: ResizeObserver | null = null;
        if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
            ro = new ResizeObserver(runFit);
            ro.observe(containerRef.current);
        }

        window.addEventListener('beforeprint', runFit);

        return () => {
            cancelled = true;
            if (ro) ro.disconnect();
            window.removeEventListener('beforeprint', runFit);
        };
    }, [fitText]);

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
                        fontSize: `${singleFontSize}px`,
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
                {lines.map((lineHtml, idx) => {
                    const rowFs = rowsStyle.fontSizes[idx] ?? baseFontSize;
                    const shouldWrap = rowsStyle.wrapFlags[idx] ?? false;
                    return (
                        <div
                            key={idx}
                            data-autofit-row="true"
                            style={{
                                height: shouldWrap ? 'auto' : `${rowsStyle.rowHeight}px`,
                                lineHeight: shouldWrap ? '1.15' : `${rowsStyle.rowHeight}px`,
                                textAlign,
                                overflow: 'hidden',
                            }}
                        >
                            <span
                                data-autofit-row-text="true"
                                style={{
                                    display: shouldWrap ? 'block' : 'inline-block',
                                    fontSize: `${rowFs}px`,
                                    whiteSpace: shouldWrap ? 'pre-wrap' : 'pre',
                                    wordBreak: shouldWrap ? 'break-word' : undefined,
                                }}
                                dangerouslySetInnerHTML={{ __html: lineHtml || '&nbsp;' }}
                            />
                        </div>
                    );
                })}
            </div>
        );
    }

    return (
        <div ref={containerRef} style={baseContainerStyle}>
            <div
                style={{
                    width: '100%',
                    fontSize: `${wrapStyle.fontSize}px`,
                    lineHeight: wrapStyle.lineHeight,
                    whiteSpace: 'pre-wrap',
                    overflowWrap: 'break-word',
                    wordBreak: 'break-word',
                }}
                dangerouslySetInnerHTML={{ __html: html }}
            />
        </div>
    );
}
