import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { RetryButton } from "../RetryButton";

describe("RetryButton", () => {
  it("affiche Réessayer", () => {
    expect(renderToStaticMarkup(<RetryButton onRetry={() => {}} />)).toContain("Réessayer");
  });

  it("le clic appelle onRetry", () => {
    const onRetry = vi.fn();
    const el = RetryButton({ onRetry });
    (el.props as { onClick: () => void }).onClick();
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
