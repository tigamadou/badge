import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const SCRIPT = path.resolve(__dirname, "../ci/selection-tests.sh");

let repo: string;

function git(...args: string[]) {
  const r = spawnSync("git", args, { cwd: repo, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")} : ${r.stderr}`);
  return r.stdout;
}

function ecrire(f: string, contenu = "x\n") {
  const p = path.join(repo, f);
  mkdirSync(path.dirname(p), { recursive: true });
  writeFileSync(p, contenu);
}

type Selection = {
  complet: string;
  lint: string;
  vitest: string;
  couverture: string;
  sources: string;
  e2e: string;
};

// Cree un commit apres `base` qui ajoute (ou modifie) les fichiers, puis lance le script.
function selection(fichiers: string[], args: string[] = [], supprimes: string[] = []): Selection {
  for (const f of fichiers) ecrire(f, `${Math.random()}\n`);
  for (const f of supprimes) rmSync(path.join(repo, f));
  git("add", "-A");
  git("commit", "-q", "--allow-empty", "-m", "changement");
  const r = spawnSync("bash", [SCRIPT, ...args, "base"], { cwd: repo, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`script : ${r.stderr}`);
  const out: Record<string, string> = {};
  for (const ligne of r.stdout.trim().split("\n")) {
    const i = ligne.indexOf("=");
    out[ligne.slice(0, i)] = ligne.slice(i + 1);
  }
  return out as Selection;
}

const AUCUN = { complet: "false", lint: "false", vitest: "false", couverture: "", sources: "", e2e: "none" };

beforeEach(() => {
  repo = mkdtempSync(path.join(tmpdir(), "selection-tests-"));
  git("init", "-q", "-b", "main");
  git("config", "user.email", "t@example.test");
  git("config", "user.name", "Test");
  git("config", "commit.gpgsign", "false");
  ecrire("README.md");
  ecrire("src/lib/vieux.ts");
  git("add", "-A");
  git("commit", "-q", "-m", "initial");
  git("tag", "base");
});

afterEach(() => rmSync(repo, { recursive: true, force: true }));

describe("selection-tests.sh : lignes de la table 2.2", () => {
  it("docs seules : tout saute", () => {
    expect(selection(["docs/v4/features/x.md", "docs/v4/guide/y.png", "CHANGELOG.md"])).toEqual(AUCUN);
  });

  it("aucun fichier modifie : tout saute", () => {
    expect(selection([])).toEqual(AUCUN);
  });

  it("src/lib : lint, vitest cible, couverture, pas d'e2e", () => {
    expect(selection(["src/lib/a.ts", "src/lib/sous/b.ts"])).toEqual({
      complet: "false",
      lint: "true",
      vitest: "true",
      couverture: "src/lib/a.ts src/lib/sous/b.ts",
      sources: "src/lib/a.ts src/lib/sous/b.ts",
      e2e: "none",
    });
  });

  it("src/app/api : couverture et pas d'e2e", () => {
    expect(selection(["src/app/api/events/route.ts"])).toEqual({
      complet: "false",
      lint: "true",
      vitest: "true",
      couverture: "src/app/api/events/route.ts",
      sources: "src/app/api/events/route.ts",
      e2e: "none",
    });
  });

  it("src/worker : vitest cible, hors couverture, pas d'e2e", () => {
    expect(selection(["src/worker/index.ts"])).toEqual({
      complet: "false",
      lint: "true",
      vitest: "true",
      couverture: "",
      sources: "src/worker/index.ts",
      e2e: "none",
    });
  });

  it("src/app/event : e2e/event et transverse", () => {
    expect(selection(["src/app/event/[eventId]/page.tsx"])).toEqual({
      complet: "false",
      lint: "true",
      vitest: "true",
      couverture: "",
      sources: "src/app/event/[eventId]/page.tsx",
      e2e: "e2e/event/ e2e/transverse/",
    });
  });

  it("src/app/org : e2e/org et transverse", () => {
    expect(selection(["src/app/org/[orgId]/page.tsx"]).e2e).toBe("e2e/org/ e2e/transverse/");
  });

  it("src/app/platform : e2e/platform et transverse", () => {
    expect(selection(["src/app/platform/page.tsx"]).e2e).toBe("e2e/platform/ e2e/transverse/");
  });

  it.each([
    "src/app/(marketing)/tarifs/page.tsx",
    "src/app/account/page.tsx",
    "src/app/login/page.tsx",
    "src/app/e/[slug]/page.tsx",
    "src/app/verify-email/page.tsx",
  ])("autre page publique %s : e2e/public et transverse", (f) => {
    expect(selection([f])).toMatchObject({
      complet: "false",
      lint: "true",
      vitest: "true",
      e2e: "e2e/public/ e2e/transverse/",
    });
  });

  it("page-docs : lint, pas de vitest, spec page-docs seule", () => {
    expect(selection(["src/content/page-docs/event/dashboard.md"])).toEqual({
      complet: "false",
      lint: "true",
      vitest: "false",
      couverture: "",
      sources: "",
      e2e: "e2e/transverse/page-docs.spec.ts",
    });
  });

  it("page-docs et page : la spec page-docs est englobee par e2e/transverse", () => {
    expect(selection(["src/content/page-docs/org/x.md", "src/app/org/[orgId]/page.tsx"]).e2e).toBe(
      "e2e/org/ e2e/transverse/",
    );
  });

  it.each([
    "src/components/ui/Button.tsx",
    "src/app/layout.tsx",
    "src/middleware.ts",
    "src/app/globals.css",
  ])("%s : vitest cible et e2e complet", (f) => {
    expect(selection([f])).toEqual({
      complet: "false",
      lint: "true",
      vitest: "true",
      couverture: "",
      sources: f,
      e2e: "complet",
    });
  });

  it("e2e/*.spec.ts : lint, pas de vitest, les specs modifiees", () => {
    expect(selection(["e2e/org/members.spec.ts", "e2e/event/badges.spec.ts"])).toEqual({
      complet: "false",
      lint: "true",
      vitest: "false",
      couverture: "",
      sources: "",
      e2e: "e2e/event/badges.spec.ts e2e/org/members.spec.ts",
    });
  });

  it("autre fichier (script, Makefile) : lint et vitest cible, pas d'e2e", () => {
    expect(selection(["scripts/foo.ts", "Makefile"])).toEqual({
      complet: "false",
      lint: "true",
      vitest: "true",
      couverture: "",
      sources: "Makefile scripts/foo.ts",
      e2e: "none",
    });
  });
});

describe("selection-tests.sh : exclusions de couverture", () => {
  it("n'inclut pas prisma.ts, types.ts de template, route NextAuth, tests, assets", () => {
    const r = selection([
      "src/lib/prisma.ts",
      "src/lib/badge-templates/standard/types.ts",
      "src/app/api/auth/[...nextauth]/route.ts",
      "src/lib/__tests__/a.test.ts",
      "src/app/api/events/__tests__/route.test.ts",
      "src/lib/logo.png",
      "src/lib/vrai.ts",
    ]);
    expect(r.couverture).toBe("src/lib/vrai.ts");
    expect(r.vitest).toBe("true");
    expect(r.sources).toContain("src/lib/__tests__/a.test.ts");
  });

  it("un fichier supprime declenche vitest mais n'est ni couvert ni passe a related", () => {
    const r = selection([], [], ["src/lib/vieux.ts"]);
    expect(r).toEqual({
      complet: "false",
      lint: "true",
      vitest: "true",
      couverture: "",
      sources: "",
      e2e: "none",
    });
  });
});

describe("selection-tests.sh : couverture et motifs glob", () => {
  it("echappe les metacaracteres glob (routes dynamiques, groupes, catch-all)", () => {
    const r = selection([
      "src/app/api/org/[orgId]/route.ts",
      "src/app/api/x/[...slug]/route.ts",
      "src/app/api/(groupe)/y/route.ts",
    ]);
    expect(r.couverture).toBe(
      [
        "src/app/api/(groupe)/y/route.ts",
        "src/app/api/org/[orgId]/route.ts",
        "src/app/api/x/[...slug]/route.ts",
      ]
        .map((f) => f.replace(/[[\](){}*?!]/g, "\\$&"))
        .join(" "),
    );
    expect(r.couverture).toContain("src/app/api/org/\\[orgId\\]/route.ts");
    // `sources` reste en chemins litteraux (arguments de `vitest related`, pas des motifs).
    expect(r.sources).toContain("src/app/api/org/[orgId]/route.ts");
  });

  it("garde les exclusions du script alignees sur coverage.exclude de vitest.config.ts", () => {
    const config = readFileSync(path.resolve(__dirname, "../../vitest.config.ts"), "utf8");
    const bloc = /exclude: \[\s*([\s\S]*?)\n {6}\],/.exec(config.slice(config.indexOf("coverage:")));
    expect(bloc).not.toBeNull();
    const motifs = [...bloc![1].matchAll(/^\s*"([^"]+)",?\s*$/gm)].map((m) => m[1]);
    expect(motifs.length).toBeGreaterThanOrEqual(5);
    for (const motif of motifs) {
      // Chemin concret qui correspond au motif (les \\[ du fichier TS deviennent des [ litteraux).
      const concret = motif
        .replace(/\\\\([[\]])/g, "$1")
        .replace(/\/\*\*$/, "/x.ts")
        .replace(/\*\*/g, "x")
        .replace(/\*/g, "x");
      const r = selection([concret]);
      expect(r.couverture, `exclusion non reprise par le script : ${motif}`).toBe("");
    }
  });
});

describe("selection-tests.sh : passage complet", () => {
  it.each([
    "prisma/schema.prisma",
    "prisma/seed/index.ts",
    "prisma/migrations/20261203000000_base/migration.sql",
    "prisma/migrations/migration_lock.toml",
    "package.json",
    "yarn.lock",
    "vitest.config.ts",
    "playwright.config.ts",
    "tsconfig.json",
    "next.config.ts",
    "src/test-setup.ts",
    "src/test-guard.ts",
    "src/test/factories.ts",
    "e2e/helpers/db.ts",
    "e2e/fixtures/auth.ts",
    ".github/workflows/ci.yml",
    "Dockerfile",
    "Dockerfile.prod",
    "docker-compose.dev.yml",
    "docker/caddy/Caddyfile",
  ])("fichier transversal %s", (f) => {
    expect(selection([f])).toEqual({
      complet: "true",
      lint: "true",
      vitest: "true",
      couverture: "",
      sources: "",
      e2e: "complet",
    });
  });

  it("une migration parmi d'autres fichiers suffit a tout lancer", () => {
    const r = selection(["docs/v4/x.md", "prisma/migrations/20261203000000_base/migration.sql"]);
    expect(r.complet).toBe("true");
    expect(r.e2e).toBe("complet");
  });

  it("un docs voisin des migrations reste sans effet", () => {
    expect(selection(["docs/v4/migrations.md"]).complet).not.toBe("true");
  });

  it("page hors table : complet", () => {
    expect(selection(["src/app/nouvelle-zone/page.tsx"]).complet).toBe("true");
  });

  it("--complet force le passage complet meme pour des docs", () => {
    expect(selection(["docs/v4/x.md"], ["--complet"])).toEqual({
      complet: "true",
      lint: "true",
      vitest: "true",
      couverture: "",
      sources: "",
      e2e: "complet",
    });
  });
});

describe("selection-tests.sh : changements mixtes", () => {
  it("additionne les cibles e2e et les fichiers, sans compter les docs", () => {
    expect(
      selection([
        "docs/v4/x.md",
        "src/lib/a.ts",
        "src/app/event/[eventId]/page.tsx",
        "src/app/org/[orgId]/page.tsx",
        "e2e/platform/events.spec.ts",
      ]),
    ).toEqual({
      complet: "false",
      lint: "true",
      vitest: "true",
      couverture: "src/lib/a.ts",
      sources: "src/app/event/[eventId]/page.tsx src/app/org/[orgId]/page.tsx src/lib/a.ts",
      e2e: "e2e/event/ e2e/org/ e2e/platform/events.spec.ts e2e/transverse/",
    });
  });

  it("composant plus page : e2e complet l'emporte", () => {
    expect(selection(["src/components/X.tsx", "src/app/org/[orgId]/page.tsx"]).e2e).toBe("complet");
  });

  it("un fichier transversal parmi d'autres suffit a tout lancer", () => {
    expect(selection(["docs/v4/x.md", "src/lib/a.ts", "yarn.lock"]).complet).toBe("true");
  });
});

describe("selection-tests.sh : arguments", () => {
  it("refuse l'absence de base et les options inconnues", () => {
    expect(spawnSync("bash", [SCRIPT], { cwd: repo }).status).toBe(2);
    expect(spawnSync("bash", [SCRIPT, "--zzz", "base"], { cwd: repo }).status).toBe(2);
  });

  it("echoue (code non nul, rien sur la sortie) si la base n'existe pas", () => {
    const r = spawnSync("bash", [SCRIPT, "origin/inconnue"], { cwd: repo, encoding: "utf8" });
    expect(r.status).not.toBe(0);
    expect(r.stdout).toBe("");
  });
});
