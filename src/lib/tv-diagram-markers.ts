export type TvDiagramPartKey =
    | 'cerceve'
    | 'ekran'
    | 'reflektor'
    | 'kasa'
    | 'ledler'
    | 'arka_kapak'
    | 'main_power';

export interface TvDiagramPartDef {
    key: TvDiagramPartKey;
    label: string;
    cx: number;
    cy: number;
    r: number;
}

/**
 * Exact pixel dimensions & circle centers of the exploded TV diagram PNG
 * used on the A4 delivery receipt template (1858 x 1166).
 * Using SVG preserveAspectRatio="xMidYMid meet" (and matching contain-box math
 * on canvas for WhatsApp PDF), all 7 marks lock dead-center onto the circles
 * regardless of how the element is moved or resized in /template-builder.
 */
export const TV_DIAGRAM_VIEWBOX = {
    width: 1858,
    height: 1166,
} as const;

export const TV_DIAGRAM_PARTS: TvDiagramPartDef[] = [
    { key: 'cerceve', label: 'Çerçeve', cx: 110.0, cy: 96.5, r: 37.5 },
    { key: 'ekran', label: 'Ekran', cx: 287.5, cy: 96.5, r: 37.5 },
    { key: 'reflektor', label: 'Reflektör', cx: 471.5, cy: 96.5, r: 37.5 },
    { key: 'kasa', label: 'Kasa', cx: 640.0, cy: 96.5, r: 37.5 },
    { key: 'ledler', label: 'Ledler', cx: 790.5, cy: 96.5, r: 37.5 },
    { key: 'arka_kapak', label: 'Arka kapak', cx: 1037.0, cy: 96.5, r: 37.5 },
    { key: 'main_power', label: 'Main / Power Kart', cx: 1433.0, cy: 96.5, r: 37.5 },
];

export const TV_DIAGRAM_MARKER_COLOR = '#1d4ed8';

/**
 * Identifies the exploded TV diagram image element inside an A4 template.
 * Matches by known element ID or wide landscape geometry (distinguishing it
 * cleanly from square ZERO logos).
 */
export function isTvDiagramElement(el: any, isRoll = false): boolean {
    if (isRoll || !el || el.type !== 'image' || !el.content) return false;
    if (el.id === 'xgx712y7e' || el.isTvDiagram === true) return true;
    const w = Number(el.width) || 0;
    const h = Number(el.height) || 0;
    if (w >= 280 && h >= 140 && w / Math.max(1, h) >= 1.35) {
        return true;
    }
    return false;
}

function addPartsFromCodeOrText(raw: unknown, out: Set<TvDiagramPartKey>) {
    if (!raw || typeof raw !== 'string') return;
    const trimmed = raw.trim();
    if (!trimmed) return;

    const upper = trimmed.toUpperCase();
    switch (upper) {
        case 'SCREEN_CHANGE':
            out.add('ekran');
            return;
        case 'SCREEN_LED_CHANGE':
            out.add('ekran');
            out.add('ledler');
            return;
        case 'LED_CHANGE':
            out.add('ledler');
            return;
        case 'LED_LGP_CHANGE':
            out.add('ledler');
            out.add('reflektor');
            return;
        case 'LGP_REPAIR':
        case 'LGP_CHANGE':
            out.add('reflektor');
            return;
        case 'BOARD_REPAIR':
        case 'MAINBOARD_CHANGE':
        case 'MAINBOARD_REPAIR':
        case 'POWER_CHANGE':
        case 'POWER_REPAIR':
            out.add('main_power');
            return;
        case 'WARRANTY_FAULT':
        case 'OTHER':
            return;
    }

    // Free-text fallback (custom repair item labels or OTHER operation descriptions)
    const lower = trimmed.toLocaleLowerCase('tr-TR');

    if (/çerçeve|cerceve/.test(lower)) {
        out.add('cerceve');
    }
    // Avoid matching "Ekran Koruma" / "Ekran Koruyucu" accessories
    if (/(ekran|panel)/.test(lower) && !/(ekran\s*koru|koruyucu)/.test(lower)) {
        out.add('ekran');
    }
    if (/(\blgp\b|reflektör|reflektor)/.test(lower)) {
        out.add('reflektor');
    }
    if (/\bkasa\b/.test(lower)) {
        out.add('kasa');
    }
    if (/(\bled\b|ledler|led\s+değişim|led\s+degisim|led\s+bar)/.test(lower)) {
        out.add('ledler');
    }
    if (/arka\s*kapak/.test(lower)) {
        out.add('arka_kapak');
    }
    if (/(anakart|ana\s*kart|mainboard|main\s*board|main\s*kart|power|besleme|kart\s*tamir|kart\s*değişim|kart\s*degisim|t-?con)/.test(lower)) {
        out.add('main_power');
    }
}

/**
 * Computes which TV diagram circles should be automatically checked for a ticket:
 * 1. Ticket's initial requestType (primary requested repair)
 * 2. All ticket.repairItems (initial items + any items added later)
 * 3. All technician ticket.operations (any operations performed/added later in workshop)
 */
export function getMarkedTvPartsForTicket(ticket: any): TvDiagramPartKey[] {
    if (!ticket) return [];
    const marked = new Set<TvDiagramPartKey>();

    // 1. Primary requestType on the ticket
    addPartsFromCodeOrText(ticket.requestType, marked);

    // 2. Repair items array (may be JSON string or array)
    let parsedItems: any[] = [];
    const rawItems = ticket.repairItems;
    if (rawItems) {
        if (typeof rawItems === 'string') {
            try {
                const parsed = JSON.parse(rawItems);
                if (Array.isArray(parsed)) parsedItems = parsed;
            } catch {
                parsedItems = [];
            }
        } else if (Array.isArray(rawItems)) {
            parsedItems = rawItems;
        }
    }
    for (const item of parsedItems) {
        if (!item) continue;
        addPartsFromCodeOrText(item.type, marked);
        if (item.customType) {
            addPartsFromCodeOrText(item.customType, marked);
        }
    }

    // 3. Technician operations added during repair
    if (Array.isArray(ticket.operations)) {
        for (const op of ticket.operations) {
            if (!op) continue;
            addPartsFromCodeOrText(op.operationType, marked);
            // Only inspect free-text notes when operationType is OTHER
            if (op.operationType === 'OTHER') {
                if (op.notes) addPartsFromCodeOrText(op.notes, marked);
                if (op.description) addPartsFromCodeOrText(op.description, marked);
            }
        }
    }

    return TV_DIAGRAM_PARTS.map((p) => p.key).filter((k) => marked.has(k));
}

/**
 * Draws dark-blue filled circles with crisp white checkmarks onto a 2D canvas
 * inside the exact object-fit: contain image rectangle (used for WhatsApp PDF generation).
 */
export function drawTvDiagramMarkersOnCanvas(
    ctx: CanvasRenderingContext2D,
    drawX: number,
    drawY: number,
    drawW: number,
    drawH: number,
    markedKeys: TvDiagramPartKey[]
) {
    if (!markedKeys || markedKeys.length === 0) return;

    const keySet = new Set(markedKeys);
    const scaleX = drawW / TV_DIAGRAM_VIEWBOX.width;
    const scaleY = drawH / TV_DIAGRAM_VIEWBOX.height;
    const scaleR = (scaleX + scaleY) / 2;

    ctx.save();
    for (const part of TV_DIAGRAM_PARTS) {
        if (!keySet.has(part.key)) continue;

        const cx = drawX + part.cx * scaleX;
        const cy = drawY + part.cy * scaleY;
        const r = part.r * scaleR;

        // Filled dark-blue circle
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = TV_DIAGRAM_MARKER_COLOR;
        ctx.fill();

        // Crisp white checkmark
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.43, cy + r * 0.03);
        ctx.lineTo(cx - r * 0.11, cy + r * 0.35);
        ctx.lineTo(cx + r * 0.46, cy - r * 0.31);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(2, r * 0.27);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
    }
    ctx.restore();
}
