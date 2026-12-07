"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/FormControls";
import { AuthCard } from "@/components/auth/AuthCard";
import { useRecaptcha } from "@/components/auth/Recaptcha";
import { safeInternalPath } from "@/lib/safe-path";
import { ActionError } from "@/lib/toast";
import { useAsyncAction } from "@/hooks/useAsyncAction";

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterForm />
    </Suspense>
  );
}

const TERMS_ERROR = "Vous devez accepter les CGU pour créer un compte.";

function RegisterForm() {
  // v4 (plan 09) : la page publique d'un evenement passe `next`. On le porte jusqu'a
  // l'API, qui l'inscrit dans le lien de verification.
  const next = safeInternalPath(useSearchParams().get("next"));
  const recaptcha = useRecaptcha();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ password?: string; confirm?: string; terms?: string }>({});
  const [done, setDone] = useState(false);

  const register = useAsyncAction(
    async () => {
      const recaptchaToken = await recaptcha.execute("register");
      if (recaptcha.enabled && !recaptchaToken) {
        throw new ActionError("La vérification anti-spam n'a pas pu démarrer. Rechargez la page et réessayez.");
      }
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        // null (reCAPTCHA desactive) -> champ omis : le serveur n'accepte qu'une chaine.
        body: JSON.stringify({ email, password, name, next, recaptchaToken: recaptchaToken ?? undefined, acceptTerms }),
      });
      if (res.status === 422 && (await res.clone().json().catch(() => null))?.code === "ACCEPTANCE_REQUIRED") {
        setFieldErrors({ terms: TERMS_ERROR });
        return false;
      }
      if (res.status === 503 && (await res.clone().json().catch(() => null))?.code === "LEGAL_SETTINGS_INCOMPLETE") {
        throw new ActionError("Inscription momentanément indisponible : les informations légales de la plateforme ne sont pas renseignées.");
      }
      if (!res.ok) throw res;
      return true;
    },
    // Succès : l'écran « Compte créé » tient lieu de retour.
    { error: "Inscription impossible.", onSuccess: (created) => { if (created) setDone(true); } },
  );
  const loading = register.pending;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    // Erreurs de champ : sous les champs, sans requête.
    if (password.length < 6) {
      setFieldErrors({ password: "Le mot de passe doit faire au moins 6 caractères." });
      return;
    }
    if (password !== confirm) {
      setFieldErrors({ confirm: "Les mots de passe ne correspondent pas." });
      return;
    }
    if (!acceptTerms) {
      setFieldErrors({ terms: TERMS_ERROR });
      return;
    }
    setFieldErrors({});
    void register.run();
  }

  return (
    <AuthCard title="Créer un compte">
      {done ? (
        <div className="space-y-4 text-center">
          <p className="text-turquoise-strong font-medium">Compte créé.</p>
          <p className="text-sm text-slate-700">
            Nous vous avons envoyé un email à <strong>{email}</strong> pour confirmer votre adresse.
            {next
              ? " Cliquez sur le lien reçu pour activer votre compte et reprendre votre inscription."
              : " Cliquez sur le lien reçu pour activer votre compte."}
          </p>
          {!next && (
            <p className="text-sm">
              <Link href="/login" className="text-navy hover:underline">Retour à la connexion</Link>
            </p>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Nom complet"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            autoComplete="name"
          />
          <Input
            label="Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
          <Input
            label="Mot de passe (min. 6 caractères)"
            type="password"
            value={password}
            error={fieldErrors.password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="new-password"
          />
          <Input
            label="Confirmer le mot de passe"
            type="password"
            value={confirm}
            error={fieldErrors.confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
            autoComplete="new-password"
          />
          <div>
            <Checkbox
              checked={acceptTerms}
              onChange={(v) => {
                if (!loading) setAcceptTerms(v);
              }}
              label={
                <span className="min-h-6 py-0.5">
                  J&apos;accepte les{" "}
                  <Link
                    href="/cgu"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-navy underline hover:no-underline"
                  >
                    CGU
                  </Link>
                </span>
              }
            />
            {fieldErrors.terms && (
              <p role="alert" className="mt-1 text-sm text-rose-600">
                {fieldErrors.terms}
              </p>
            )}
          </div>
          <Button type="submit" className="w-full" loading={loading}>
            Créer mon compte
          </Button>
          <p className="text-sm text-center text-slate-600">
            Déjà inscrit ?{" "}
            <Link href="/login" className="text-navy hover:underline">
              Se connecter
            </Link>
          </p>
        </form>
      )}
    </AuthCard>
  );
}
