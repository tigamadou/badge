import { btnPrimaryLg } from "@/components/marketing/styles";

export function RetryButton({ onRetry }: { onRetry: () => void }) {
  return (
    <button type="button" onClick={onRetry} className={btnPrimaryLg}>
      Réessayer
    </button>
  );
}
