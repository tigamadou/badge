import { LEGAL_FALLBACK_CONTACT_EMAIL } from "@/lib/legal/registry";

export function LegalUnavailable() {
  return (
    <>
      <h2>Document momentanément indisponible</h2>
      <p>
        Ce document ne peut pas être affiché pour le moment. Merci de réessayer dans quelques instants ou de nous
        écrire à{" "}
        <a href={`mailto:${LEGAL_FALLBACK_CONTACT_EMAIL}`}>{LEGAL_FALLBACK_CONTACT_EMAIL}</a>.
      </p>
    </>
  );
}
