/**
 * SVG sprite normalizer, shared by server and client. String-level only, so
 * it runs without a DOM: validation, background removal, cropping and sizing.
 */

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const MAX_SVG_BYTES = 200 * 1024;

export class RejectedSvg extends Error {}

export function readViewBox(svg: string): Box | null {
  const open = svg.match(/<svg\b[^>]*>/i)?.[0] ?? "";
  const vb = open.match(/viewBox\s*=\s*["']([^"']+)["']/i)?.[1];
  if (vb) {
    const [x, y, w, h] = vb.trim().split(/[\s,]+/).map(Number);
    if ([x, y, w, h].every(Number.isFinite) && w! > 0 && h! > 0) return { x: x!, y: y!, w: w!, h: h! };
  }
  const w = parseFloat(open.match(/\swidth\s*=\s*["']([\d.]+)/i)?.[1] ?? "");
  const h = parseFloat(open.match(/\sheight\s*=\s*["']([\d.]+)/i)?.[1] ?? "");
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
 * Returns the opening tag of the first drawn element when it is a rect (or a
 * simple rectangular path) covering at least 95% of the viewBox.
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
  const kind = first[1]!.toLowerCase();
  if (kind === "rect") {
    return coversBox(attr(tag, "width"), box.w) && coversBox(attr(tag, "height"), box.h) ? tag : null;
  }
  if (kind === "path") {
    const d = attr(tag, "d") ?? "";
    const nums = d.match(/-?[\d.]+/g)?.map(Number) ?? [];
    const simple = /^\s*M[^a-zA-Z]*([HVLhvl][^a-zA-Z]*){3,4}[Zz]?\s*$/.test(d);
    return simple && nums.some((n) => n >= box.w * 0.95) && nums.some((n) => n >= box.h * 0.95) ? tag : null;
  }
  return null;
}

/** Returns a reason when the SVG must not be used, otherwise null. */
export function checkSvg(svg: string): string | null {
  if (!svg || !/<svg\b/i.test(svg)) return "not an SVG document";
  if (new TextEncoder().encode(svg).length > MAX_SVG_BYTES) return "larger than 200 KB";
  if (/<script\b/i.test(svg)) return "contains a script element";
  if (/<foreignObject\b/i.test(svg)) return "contains a foreignObject element";
  if (/\son[a-z]+\s*=/i.test(svg)) return "contains an event handler attribute";
  if (/href\s*=\s*["']\s*(?!#|data:image\/)/i.test(svg)) return "references an external resource";
  if (!readViewBox(svg)) return "has no viewBox or size";
  if (!/<(path|rect|circle|ellipse|polygon|polyline|line|use|text|image)\b/i.test(svg)) return "has no drawn elements";
  return null;
}

/** Validates the SVG and removes an obvious full-size background rectangle. Throws RejectedSvg. */
export function normalizeSvg(svg: string): string {
  const reason = checkSvg(svg);
  if (reason) throw new RejectedSvg(reason);
  const bg = findBackgroundRect(svg);
  if (!bg) return svg;
  const at = svg.indexOf(bg);
  let end = at + bg.length;
  if (!bg.endsWith("/>")) {
    const close = svg.slice(end).match(/^\s*<\/(rect|path)>/i);
    if (close) end += close[0].length;
  }
  return svg.slice(0, at) + svg.slice(end);
}

/**
 * Wraps the SVG so that only `crop` (in the SVG's own viewBox units) is shown.
 * With `rotate`, the result is turned 90 degrees clockwise (right end goes to the bottom).
 */
export function cropSvg(svg: string, crop: Box, rotate = false): string {
  const vb = readViewBox(svg);
  if (!vb) throw new RejectedSvg("has no viewBox or size");
  const clean = svg.replace(/<\?xml[^>]*>/gi, "").replace(/<!DOCTYPE[^>]*>/gi, "");
  const open = clean.match(/<svg\b[^>]*>/i)![0];
  const inner = open
    .replace(/\s(x|y|width|height)\s*=\s*["'][^"']*["']/gi, "")
    .replace(/^<svg/i, `<svg x="${vb.x}" y="${vb.y}" width="${vb.w}" height="${vb.h}"`);
  const body = clean.replace(open, inner);
  const W = rotate ? crop.h : crop.w;
  const H = rotate ? crop.w : crop.h;
  const transform = rotate
    ? `translate(${crop.h} 0) rotate(90) translate(${-crop.x} ${-crop.y})`
    : `translate(${-crop.x} ${-crop.y})`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><g transform="${transform}">${body}</g></svg>`;
}

export interface SlotSize {
  /** Target width or height; the other side follows the aspect ratio. */
  w?: number;
  h?: number;
  maxW: number;
  maxH: number;
}

/** Scales a w x h sprite to a slot's target size, keeping the aspect ratio. */
export function fitBox(w: number, h: number, size: SlotSize): { w: number; h: number } {
  let s = size.w ? size.w / w : size.h ? size.h / h : 1;
  s = Math.min(s, size.maxW / w, size.maxH / h);
  return { w: Math.round(w * s), h: Math.round(h * s) };
}
