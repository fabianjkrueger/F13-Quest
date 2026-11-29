import { describe, expect, it } from "vitest";
import { checkSvg, cropSvg, findBackgroundRect, fitBox, normalizeSvg, readViewBox, RejectedSvg } from "./normalize";

const svg = (body: string, open = 'viewBox="0 0 100 50" width="100" height="50"') =>
  `<svg xmlns="http://www.w3.org/2000/svg" ${open}>${body}</svg>`;
const circle = '<circle cx="50" cy="25" r="10" fill="red"/>';

describe("readViewBox", () => {
  it("reads the viewBox", () => {
    expect(readViewBox(svg(circle, 'viewBox="10 20 300 150"'))).toEqual({ x: 10, y: 20, w: 300, h: 150 });
  });
  it("falls back to width and height", () => {
    expect(readViewBox(svg(circle, 'width="64" height="32"'))).toEqual({ x: 0, y: 0, w: 64, h: 32 });
  });
  it("returns null without either", () => {
    expect(readViewBox(svg(circle, ""))).toBeNull();
  });
});

describe("findBackgroundRect", () => {
  it("finds a full-size first rect", () => {
    expect(findBackgroundRect(svg('<rect width="100" height="50" fill="#fff"/>' + circle))).not.toBeNull();
    expect(findBackgroundRect(svg('<rect width="100%" height="100%" fill="#fff"/>' + circle))).not.toBeNull();
  });
  it("finds a full-size rectangular path", () => {
    expect(findBackgroundRect(svg('<path d="M0 0H100V50H0Z" fill="#fff"/>' + circle))).not.toBeNull();
  });
  it("ignores small rects and rects that are not first", () => {
    expect(findBackgroundRect(svg('<rect width="20" height="20"/>' + circle))).toBeNull();
    expect(findBackgroundRect(svg(circle + '<rect width="100" height="50"/>'))).toBeNull();
  });
  it("skips defs", () => {
    expect(findBackgroundRect(svg('<defs><rect id="r" width="1" height="1"/></defs><rect width="100" height="50"/>'))).not.toBeNull();
  });
});

describe("checkSvg / normalizeSvg", () => {
  it("accepts a plain drawing", () => {
    expect(checkSvg(svg(circle))).toBeNull();
  });
  it("rejects scripts, foreignObject, handlers and external references", () => {
    expect(checkSvg(svg(circle + "<script>alert(1)</script>"))).toMatch(/script/);
    expect(checkSvg(svg("<foreignObject></foreignObject>" + circle))).toMatch(/foreignObject/);
    expect(checkSvg(svg(`<circle onload="x()" r="1"/>`))).toMatch(/event handler/);
    expect(checkSvg(svg(`<image href="https://example.com/a.png"/>`))).toMatch(/external/);
  });
  it("allows internal references", () => {
    expect(checkSvg(svg(`<use href="#a"/>` + circle))).toBeNull();
  });
  it("rejects empty and oversized documents", () => {
    expect(checkSvg("")).not.toBeNull();
    expect(checkSvg(svg(""))).toMatch(/no drawn/);
    expect(checkSvg(svg(circle + `<!-- ${"x".repeat(210 * 1024)} -->`))).toMatch(/200 KB/);
  });
  it("throws RejectedSvg for unusable input", () => {
    expect(() => normalizeSvg("<html></html>")).toThrow(RejectedSvg);
  });
  it("removes the background rect and keeps the rest", () => {
    const out = normalizeSvg(svg('<rect width="100" height="50" fill="#fff"></rect>' + circle));
    expect(out).not.toContain("<rect");
    expect(out).toContain("<circle");
  });
});

describe("cropSvg", () => {
  it("sets the outer size to the crop box", () => {
    const out = cropSvg(svg(circle), { x: 40, y: 15, w: 20, h: 10 });
    expect(out).toMatch(/^<svg[^>]*viewBox="0 0 20 10" width="20" height="10"/);
    expect(out).toContain('translate(-40 -15)');
    expect(out).toContain('<svg x="0" y="0" width="100" height="50"');
  });
  it("swaps width and height when rotating", () => {
    const out = cropSvg(svg(circle), { x: 0, y: 0, w: 80, h: 20 }, true);
    expect(out).toMatch(/viewBox="0 0 20 80"/);
    expect(out).toContain("rotate(90)");
  });
});

describe("fitBox", () => {
  it("scales to a target width", () => {
    expect(fitBox(200, 100, { w: 70, maxW: 100, maxH: 100 })).toEqual({ w: 70, h: 35 });
  });
  it("scales to a target height and respects the maximum width", () => {
    expect(fitBox(100, 100, { h: 44, maxW: 48, maxH: 48 })).toEqual({ w: 44, h: 44 });
    expect(fitBox(400, 100, { h: 44, maxW: 48, maxH: 48 })).toEqual({ w: 48, h: 12 });
  });
});
