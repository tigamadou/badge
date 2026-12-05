import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { CharCounter, counterState } from "../CharCounter";

describe("counterState", () => {
  it("normal, au-delà du repère, au maximum", () => {
    expect(counterState(10, 60, 120)).toBe("normal");
    expect(counterState(60, 60, 120)).toBe("normal");
    expect(counterState(61, 60, 120)).toBe("over-hint");
    expect(counterState(120, 60, 120)).toBe("at-max");
  });
});

describe("CharCounter", () => {
  it("annonce poliment le décompte et le repère", () => {
    const html = renderToStaticMarkup(<CharCounter length={10} hint={60} max={120} />);
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("10 / 60 caractères conseillés (maximum 120)");
    expect(html).not.toContain("tronqué");
  });

  it("avertit au-delà du repère puis au maximum", () => {
    expect(renderToStaticMarkup(<CharCounter length={70} hint={60} max={120} />)).toContain("risque d&#x27;être tronqué");
    expect(renderToStaticMarkup(<CharCounter length={120} hint={60} max={120} />)).toContain("maximum atteint");
  });
});
