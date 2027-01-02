import React from 'react';
import {
    TV_DIAGRAM_MARKER_COLOR,
    TV_DIAGRAM_PARTS,
    TV_DIAGRAM_VIEWBOX,
    TvDiagramPartKey,
} from '@/lib/tv-diagram-markers';

interface TvDiagramImageProps {
    src: string;
    markedParts: TvDiagramPartKey[];
    alt?: string;
    pointerEventsNone?: boolean;
}

/**
 * Renders the exploded TV diagram image with an exact-aligned vector SVG overlay
 * marking active/changed parts with dark-blue filled circles + white checkmarks.
 * Also stamps `data-tv-markers` on the <img> so WhatsApp PDF rasterization draws
 * the exact same markers on top of the rasterized diagram in Layer 2.
 */
export default function TvDiagramImage({
    src,
    markedParts,
    alt = 'TV Parça Şeması',
    pointerEventsNone = false,
}: TvDiagramImageProps) {
    const markedSet = new Set(markedParts);
    const activeParts = TV_DIAGRAM_PARTS.filter((p) => markedSet.has(p.key));

    return (
        <div
            style={{
                position: 'relative',
                width: '100%',
                height: '100%',
                pointerEvents: pointerEventsNone ? 'none' : undefined,
            }}
        >
            <img
                src={src}
                alt={alt}
                data-tv-markers={markedParts.join(',')}
                style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'contain',
                    display: 'block',
                    WebkitPrintColorAdjust: 'exact',
                    printColorAdjust: 'exact',
                }}
            />
            {activeParts.length > 0 && (
                <svg
                    data-tv-diagram-overlay="true"
                    viewBox={`0 0 ${TV_DIAGRAM_VIEWBOX.width} ${TV_DIAGRAM_VIEWBOX.height}`}
                    preserveAspectRatio="xMidYMid meet"
                    style={{
                        position: 'absolute',
                        inset: 0,
                        width: '100%',
                        height: '100%',
                        pointerEvents: 'none',
                        WebkitPrintColorAdjust: 'exact',
                        printColorAdjust: 'exact',
                    }}
                >
                    {activeParts.map((part) => {
                        const x1 = part.cx - part.r * 0.43;
                        const y1 = part.cy + part.r * 0.03;
                        const x2 = part.cx - part.r * 0.11;
                        const y2 = part.cy + part.r * 0.35;
                        const x3 = part.cx + part.r * 0.46;
                        const y3 = part.cy - part.r * 0.31;
                        return (
                            <g key={part.key}>
                                <circle
                                    cx={part.cx}
                                    cy={part.cy}
                                    r={part.r}
                                    fill={TV_DIAGRAM_MARKER_COLOR}
                                />
                                <path
                                    d={`M ${x1} ${y1} L ${x2} ${y2} L ${x3} ${y3}`}
                                    fill="none"
                                    stroke="#ffffff"
                                    strokeWidth={part.r * 0.27}
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                />
                            </g>
                        );
                    })}
                </svg>
            )}
        </div>
    );
}
