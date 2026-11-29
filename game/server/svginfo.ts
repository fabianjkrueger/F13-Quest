/** Small string-level SVG inspection helpers (no DOM on the server). */

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function readViewBox(svg: string): Box | null {
  const open = svg.match(/<svg\b[^>]*>/i)?.[0] ?? "";
  const vb = open.match(/viewBox\s*=\s*["']([^"']+)["']/i)?.[1];
  if (vb) {
    const [x, y, w, h] = vb.trim().split(/[\s,]+/).map(Number);
    if ([x, y, w, h].every(Number.isFinite) && w! > 0 && h! > 0) return { x: x!, y: y!, w: w!, h: h! };
  }
  const w = parseFloat(open.match(/\bwidth\s*=\s*["']([\d.]+)/i)?.[1] ?? "");
  const h = parseFloat(open.match(/\bheight\s*=\s*["']([\d.]+)/i)?.[1] ?? "");
  return w > 0 && h > 0 ? { x: 0, y: 0, w, h } : null;
}

function attr(tag: string, name: string): string | undefined {
  return tag.match(new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, "i"))?.[1];
}

function coversBox(value: string | undefined, size: number): boolean {
  if (!value) return false;
  if (value.trim().endsWith("%")) return parseFloat(value) >= 95;
  return parseFloat(value) >= size * 0.95;
}

/**
 * True when the first drawn element is a rect (or rectangular path) covering
 * at least 95% of the viewBox, i.e. an opaque background.
 */
export function findBackgroundRect(svg: string): string | null {
  const box = readViewBox(svg);
  if (!box) return null;
  const body = svg
    .replace(/<defs\b[\s\S]*?<\/defs>/gi, "")
    .replace(/<(title|desc|style)\b[\s\S]*?<\/\1>/gi, "");
  const first = body.match(/<(rect|path|circle|ellipse|polygon|polyline|line|use|image|text)\b[^>]*>/i);
  if (!first) return null;
  const tag = first[0];
  if (first[1]!.toLowerCase() === "rect") {
    return coversBox(attr(tag, "width"), box.w) && coversBox(attr(tag, "height"), box.h) ? tag : null;
  }
  if (first[1]!.toLowerCase() === "path") {
    const nums = (attr(tag, "d") ?? "").match(/-?[\d.]+/g)?.map(Number) ?? [];
    const d = attr(tag, "d") ?? "";
    const simple = /^[\s]*M[^a-zA-Z]*([HVLhvl][^a-zA-Z]*){3,4}[Zz]?\s*$/.test(d);
    return simple && nums.some((n) => n >= box.w * 0.95) && nums.some((n) => n >= box.h * 0.95) ? tag : null;
  }
  return null;
}
