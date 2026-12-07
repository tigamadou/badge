"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/FormControls";
import { PasswordMeter } from "@/components/ui/PasswordMeter";
import { useRecaptcha } from "@/components/auth/Recaptcha";
import { ActionError } from "@/lib/toast";
import { useAsyncAction } from "@/hooks/useAsyncAction";

export type PendingAcceptanceItem = {
  documentKey: "terms" | "service-terms";
  orgId: string | null;
  orgName: string | null;
};

type Props = {
  token: string;
  pending?: PendingAcceptanceItem[];
};

const LEGAL_LINK = "text-navy underline hover:no-underline";

const TERMS_ERROR = "Vous devez accepter les CGU pour activer votre compte.";

function FieldError({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="mt-1 text-sm text-rose-600">
      {children}
    </p>
  );
}

function pwScore(v: string): 0 | 1 | 2 | 3 | 4 {
  let s = 0;
  if (v.length >= 6) s++;
  if (v.length >= 10) s++;
  if (/[A-Z]/.test(v) && /[a-z]/.test(v)) s++;
  if (/\d/.test(v) || /[^A-Za-z0-9]/.test(v)) s++;
  return Math.min(4, s) as 0 | 1 | 2 | 3 | 4;
}
const PW_LABEL = ["très faible", "faible", "moyenne", "correcte", "forte"];

export default function SetupPasswordForm({ token, pending = [] }: Props) {
  const router = useRouter();
  const recaptcha = useRecaptcha();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ password?: string; confirm?: string }>({});
  const [navigating, setNavigating] = useState(false);
  const needsTerms = pending.some((p) => p.documentKey === "terms");
  const serviceOrgs = pending.filter((p) => p.documentKey === "service-terms" && p.orgId);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acceptedOrgIds, setAcceptedOrgIds] = useState<string[]>([]);
  const [acceptErrors, setAcceptErrors] = useState<{ terms?: string; orgs: Record<string, string> }>({ orgs: {} });

  const setup = useAsyncAction(
    async () => {
      const recaptchaToken = await recaptcha.execute("setup_password");
      if (recaptcha.enabled && !recaptchaToken) {
        throw new ActionError("La vérification anti-spam n'a pas pu démarrer. Rechargez la page et réessayez.");
      }
      const res = await fetch("/api/auth/setup-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // null (reCAPTCHA desactive) -> champ omis : le serveur n'accepte qu'une chaine.
        body: JSON.stringify({ token, password,
          recaptchaToken: recaptchaToken ?? undefined,
          acceptTerms: needsTerms ? acceptTerms : undefined,
          acceptServiceTermsOrgIds: serviceOrgs.length > 0 ? acceptedOrgIds : undefined,
        }),
      });
      if (res.status === 422) {
        const body = await res.clone().json().catch(() => null);
        if (body?.code === "ACCEPTANCE_REQUIRED") {
          setAcceptErrors(errorsFor(body.missing ?? []));
          return null;
        }
      }
      if (res.status === 503 && (await res.clone().json().catch(() => null))?.code === "LEGAL_SETTINGS_INCOMPLETE") {
        throw new ActionError("Inscription momentanément indisponible : les informations légales de la plateforme ne sont pas renseignées.");
      }
      if (!res.ok) throw res;
      const data = await res.json();
      return typeof data.email === "string" ? data.email : "";
    },
    {
      error: "Une erreur est survenue",
      // Redirection sans toast ; navigating garde le bouton bloqué pendant router.push.
      onSuccess: (email) => {
        if (email === null) return;
        setNavigating(true);
        router.push(email ? `/login?email=${encodeURIComponent(email)}` : "/login");
      },
    },
  );
  const loading = setup.pending || navigating;

  function errorsFor(missing: { documentKey: string; orgId: string | null }[]) {
    const orgs: Record<string, string> = {};
    let terms: string | undefined;
    for (const m of missing) {
      if (m.documentKey === "terms") terms = TERMS_ERROR;
      else if (m.orgId) orgs[m.orgId] = serviceError(m.orgId);
    }
    return { terms, orgs };
  }

  function serviceError(orgId: string) {
    const name = serviceOrgs.find((o) => o.orgId === orgId)?.orgName ?? "cette organisation";
    return `Vous devez accepter les conditions de service pour ${name}.`;
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    // Erreurs de champ : sous les champs, sans requête.
    if (password.length < 6) {
      setFieldErrors({ password: "Le mot de passe doit contenir au moins 6 caractères." });
      return;
    }
    if (password !== confirmPassword) {
      setFieldErrors({ confirm: "Les mots de passe ne correspondent pas." });
      return;
    }
    const orgs: Record<string, string> = {};
    for (const o of serviceOrgs) if (!acceptedOrgIds.includes(o.orgId!)) orgs[o.orgId!] = serviceError(o.orgId!);
    const terms = needsTerms && !acceptTerms ? TERMS_ERROR : undefined;
    if (terms || Object.keys(orgs).length > 0) {
      setFieldErrors({});
      setAcceptErrors({ terms, orgs });
      return;
    }
    setFieldErrors({});
    setAcceptErrors({ orgs: {} });
    void setup.run();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <Input
          label="Nouveau mot de passe"
          type="password"
          value={password}
          error={fieldErrors.password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={6}
          autoComplete="new-password"
          disabled={loading}
        />
        <PasswordMeter score={pwScore(password)} />
        {password && (
          <p className="-mt-1 text-[13px] text-slate-500">
            Robustesse :{" "}
            <b className={pwScore(password) >= 3 ? "text-turquoise-strong" : "text-rose-700"}>{PW_LABEL[pwScore(password)]}</b>
          </p>
        )}
      </div>
      <Input
        label="Confirmer le mot de passe"
        type="password"
        value={confirmPassword}
        error={fieldErrors.confirm}
        onChange={(e) => setConfirmPassword(e.target.value)}
        required
        minLength={6}
        autoComplete="new-password"
        disabled={loading}
      />
      {needsTerms && (
        <div>
          <Checkbox
            checked={acceptTerms}
            onChange={(v) => {
              if (!loading) setAcceptTerms(v);
            }}
            label={
              <span className="min-h-6 py-0.5">
                J&apos;accepte les{" "}
                <a href="/cgu" target="_blank" rel="noopener noreferrer" className={LEGAL_LINK}>
                  CGU
                </a>
              </span>
            }
          />
          {acceptErrors.terms && <FieldError>{acceptErrors.terms}</FieldError>}
        </div>
      )}
      {serviceOrgs.map((o) => (
        <div key={o.orgId}>
          <Checkbox
            checked={acceptedOrgIds.includes(o.orgId!)}
            onChange={(v) => {
              if (loading) return;
              setAcceptedOrgIds((ids) => (v ? [...ids, o.orgId!] : ids.filter((id) => id !== o.orgId)));
            }}
            label={
              <span className="min-h-6 py-0.5">
                J&apos;accepte les{" "}
                <a href="/conditions-de-service" target="_blank" rel="noopener noreferrer" className={LEGAL_LINK}>
                  conditions de service
                </a>{" "}
                pour {o.orgName}
              </span>
            }
          />
          {acceptErrors.orgs[o.orgId!] && <FieldError>{acceptErrors.orgs[o.orgId!]}</FieldError>}
        </div>
      ))}
      <Button type="submit" className="w-full" loading={loading}>
        Activer mon compte
      </Button>
    </form>
  );
}
