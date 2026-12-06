import { prisma } from "@/lib/prisma";
import { DEFAULT_PLAN_NAME } from "@/lib/subscription";

// Donnees de reference de l'application (spec 42) : plans, motifs de rejet, gabarit
// d'impression, accessoires de la boutique, reglages de la plateforme.
//
// Deux regles de remplissage :
// - `empty-tables` (prod et preprod, service `init`) : une table n'est remplie que si elle est
//   vide ; une table non vide n'est jamais completee ni modifiee. Un element supprime ou renomme
//   depuis l'interface ne revient donc pas.
// - `missing-items` (seed `minimal`, dev) : chaque element absent (par nom, libelle ou slug) est
//   cree ; un element present n'est pas modifie.

export type FillMode = "empty-tables" | "missing-items";
type Env = Record<string, string | undefined>;

export const DEFAULT_LAYOUT_NAME = "A3 standard";

const DEFAULT_PLANS = [
  { name: DEFAULT_PLAN_NAME, maxEvents: 1, maxParticipantsPerEvent: 100, publicVisible: true, position: 0 },
  {
    name: "Standard",
    maxEvents: 10,
    maxParticipantsPerEvent: 1000,
    price: 15000,
    publicVisible: true,
    position: 1,
    highlighted: true,
  },
];

const REJECTION_REASONS: Array<{ label: string; scope: "PROFILE" | "REGISTRATION" | "BOTH"; sortOrder: number }> = [
  { label: "Photo illisible ou de mauvaise qualite", scope: "PROFILE", sortOrder: 10 },
  { label: "Photo non conforme (visage non visible)", scope: "PROFILE", sortOrder: 20 },
  { label: "Piece d'identite illisible", scope: "PROFILE", sortOrder: 30 },
  { label: "Piece d'identite expiree", scope: "PROFILE", sortOrder: 40 },
  { label: "Informations incoherentes entre la piece et le profil", scope: "PROFILE", sortOrder: 50 },
  { label: "Document suspecte de falsification", scope: "BOTH", sortOrder: 60 },
  { label: "Categorie demandee non justifiee", scope: "REGISTRATION", sortOrder: 70 },
  { label: "Quota de la categorie atteint", scope: "REGISTRATION", sortOrder: 80 },
  { label: "Inscription en doublon", scope: "REGISTRATION", sortOrder: 90 },
  { label: "Fond non blanc", scope: "PROFILE", sortOrder: 21 },
  { label: "Visage non visible ou non centré", scope: "PROFILE", sortOrder: 22 },
  { label: "Photo floue ou sombre", scope: "PROFILE", sortOrder: 23 },
  { label: "Couvre-chef ou lunettes de soleil", scope: "PROFILE", sortOrder: 24 },
];

// A3 portrait, marges 10 mm, 5 mm entre les badges ; longueurs en dixiemes de mm.
const DEFAULT_LAYOUT = {
  name: DEFAULT_LAYOUT_NAME,
  sheetWidth: 2970,
  sheetHeight: 4200,
  sheetOrientation: "PORTRAIT" as const,
  marginTop: 100,
  marginRight: 100,
  marginBottom: 100,
  marginLeft: 100,
  gapHorizontal: 50,
  gapVertical: 50,
};

// Accessoires de la boutique d'impression. Prix en FCFA ; paliers [quantite minimale, prix
// unitaire]. Le porte-badge est un accessoire : le support de badge (PVC, carton) est le badge
// imprime lui-meme, produit de famille BADGE.
type AccessoryOption = {
  name: string;
  help?: string;
  type: "CHOICE" | "COLOR" | "TEXT" | "FILE";
  required?: boolean;
  priceDelta?: number;
  maxLength?: number;
  values?: Array<{ label: string; colorHex?: string; priceDelta?: number }>;
};
export const ACCESSORIES: Array<{
  slug: string;
  name: string;
  category: string;
  description: string;
  basePrice: number;
  minQuantity: number;
  leadTimeDays: number;
  tiers: Array<[number, number]>;
  options: AccessoryOption[];
}> = [
  {
    slug: "porte-badge-souple",
    name: "Porte-badge souple",
    category: "Porte-badges",
    description: "Pochette transparente en PVC souple, fermeture zip, pour badge format carte.",
    basePrice: 200,
    minQuantity: 10,
    leadTimeDays: 2,
    tiers: [[100, 170], [500, 150]],
    options: [
      {
        name: "Format",
        type: "CHOICE",
        required: true,
        values: [{ label: "Carte (86 × 54 mm)" }, { label: "A6 (105 × 148 mm)", priceDelta: 50 }],
      },
      {
        name: "Sens",
        type: "CHOICE",
        required: true,
        values: [{ label: "Vertical" }, { label: "Horizontal" }],
      },
    ],
  },
  {
    slug: "porte-badge-rigide",
    name: "Porte-badge rigide",
    category: "Porte-badges",
    description: "Étui rigide transparent, protège le badge des plis et des projections.",
    basePrice: 500,
    minQuantity: 10,
    leadTimeDays: 3,
    tiers: [[100, 450], [500, 400]],
    options: [
      {
        name: "Sens",
        type: "CHOICE",
        required: true,
        values: [{ label: "Vertical" }, { label: "Horizontal" }],
      },
    ],
  },
  {
    slug: "cordon-tour-de-cou",
    name: "Cordon tour de cou",
    category: "Cordons",
    description: "Cordon polyester 15 mm avec mousqueton, attache de sécurité au niveau de la nuque.",
    basePrice: 500,
    minQuantity: 20,
    leadTimeDays: 7,
    tiers: [[100, 450], [500, 380]],
    options: [
      {
        name: "Couleur",
        type: "COLOR",
        required: true,
        values: [
          { label: "Noir", colorHex: "#111827" },
          { label: "Bleu", colorHex: "#1D4ED8" },
          { label: "Rouge", colorHex: "#DC2626" },
          { label: "Vert", colorHex: "#16A34A" },
          { label: "Blanc", colorHex: "#FFFFFF" },
        ],
      },
      {
        name: "Marquage",
        help: "Texte imprimé sur toute la longueur du cordon.",
        type: "TEXT",
        priceDelta: 150,
        maxLength: 40,
      },
      {
        name: "Logo",
        help: "Logo vectoriel (PDF ou PNG haute définition) imprimé sur le cordon.",
        type: "FILE",
        priceDelta: 200,
      },
    ],
  },
  {
    slug: "pince-crocodile",
    name: "Pince crocodile",
    category: "Fixations",
    description: "Pince métallique avec languette transparente, à fixer au vêtement.",
    basePrice: 150,
    minQuantity: 10,
    leadTimeDays: 2,
    tiers: [[100, 120]],
    options: [],
  },
  {
    slug: "enrouleur-de-badge",
    name: "Enrouleur de badge",
    category: "Fixations",
    description: "Enrouleur rétractable avec cordon de 60 cm et clip ceinture.",
    basePrice: 800,
    minQuantity: 10,
    leadTimeDays: 5,
    tiers: [[100, 700]],
    options: [
      {
        name: "Couleur",
        type: "COLOR",
        required: true,
        values: [
          { label: "Noir", colorHex: "#111827" },
          { label: "Blanc", colorHex: "#FFFFFF" },
          { label: "Bleu", colorHex: "#1D4ED8" },
        ],
      },
    ],
  },
];

// SMTP lu dans `PLATFORM_SMTP_*` ; null si aucun hote n'est fourni (valeurs par defaut du schema).
function smtpFromEnv(env: Env) {
  if (!env.PLATFORM_SMTP_HOST) return null;
  return {
    smtpHost: env.PLATFORM_SMTP_HOST,
    smtpPort: parseInt(env.PLATFORM_SMTP_PORT || "587", 10),
    smtpFrom: env.PLATFORM_SMTP_FROM || "noreply@badge.local",
    smtpUser: env.PLATFORM_SMTP_USER ?? "",
    smtpPassword: env.PLATFORM_SMTP_PASSWORD ?? "",
    smtpSecure: env.PLATFORM_SMTP_SECURE === "true",
  };
}

/**
 * Reglages de la plateforme (prod et preprod) : ligne creee si absente ; SMTP pris dans
 * `PLATFORM_SMTP_*` seulement s'il n'est pas configure (`smtpHost` vide). Une fois configure, il
 * appartient a l'interface : rien d'autre n'est jamais modifie.
 */
export async function ensurePlatformSettings(env: Env): Promise<"created" | "smtp-filled" | "unchanged"> {
  const current = await prisma.platformSettings.findUnique({ where: { id: "singleton" } });
  const smtp = smtpFromEnv(env);
  if (!current) {
    await prisma.platformSettings.create({ data: { id: "singleton", ...smtp } });
    return "created";
  }
  if (current.smtpHost === "" && smtp) {
    await prisma.platformSettings.update({ where: { id: "singleton" }, data: smtp });
    return "smtp-filled";
  }
  return "unchanged";
}

async function fillPlans(mode: FillMode): Promise<number> {
  if (mode === "empty-tables" && (await prisma.plan.count()) > 0) return 0;
  let created = 0;
  for (const plan of DEFAULT_PLANS) {
    if (await prisma.plan.findUnique({ where: { name: plan.name } })) continue;
    await prisma.plan.create({ data: plan });
    created++;
  }
  return created;
}

async function fillRejectionReasons(mode: FillMode): Promise<number> {
  if (mode === "empty-tables" && (await prisma.rejectionReason.count()) > 0) return 0;
  let created = 0;
  for (const reason of REJECTION_REASONS) {
    if (await prisma.rejectionReason.findFirst({ where: { label: reason.label } })) continue;
    await prisma.rejectionReason.create({ data: reason });
    created++;
  }
  return created;
}

async function fillLayouts(mode: FillMode): Promise<number> {
  if (mode === "empty-tables" && (await prisma.printSheetLayout.count()) > 0) return 0;
  if (await prisma.printSheetLayout.findUnique({ where: { name: DEFAULT_LAYOUT_NAME } })) return 0;
  await prisma.printSheetLayout.create({ data: DEFAULT_LAYOUT });
  return 1;
}

async function fillAccessories(mode: FillMode): Promise<number> {
  if (mode === "empty-tables" && (await prisma.printProduct.count({ where: { kind: "ACCESSORY" } })) > 0) return 0;
  let created = 0;
  for (const [position, a] of ACCESSORIES.entries()) {
    if (await prisma.printProduct.findUnique({ where: { slug: a.slug } })) continue;
    await prisma.printProduct.create({
      data: {
        kind: "ACCESSORY",
        slug: a.slug,
        name: a.name,
        category: a.category,
        description: a.description,
        basePrice: a.basePrice,
        minQuantity: a.minQuantity,
        leadTimeDays: a.leadTimeDays,
        position,
        published: true,
        priceTiers: { create: a.tiers.map(([minQuantity, unitPrice]) => ({ minQuantity, unitPrice })) },
        options: {
          create: a.options.map((o, i) => ({
            name: o.name,
            help: o.help,
            type: o.type,
            required: o.required ?? false,
            priceDelta: o.priceDelta ?? 0,
            maxLength: o.maxLength,
            position: i,
            values: {
              create: (o.values ?? []).map((v, j) => ({
                label: v.label,
                colorHex: v.colorHex,
                priceDelta: v.priceDelta ?? 0,
                position: j,
              })),
            },
          })),
        },
      },
    });
    created++;
  }
  return created;
}

export type ReferenceDataReport = { plans: number; rejectionReasons: number; layouts: number; accessories: number };

/** Plans, motifs de rejet, gabarit d'impression et accessoires selon la regle `mode`. */
export async function ensureReferenceData(mode: FillMode): Promise<ReferenceDataReport> {
  const report = {
    plans: await fillPlans(mode),
    rejectionReasons: await fillRejectionReasons(mode),
    layouts: await fillLayouts(mode),
    accessories: await fillAccessories(mode),
  };
  console.log(
    `Donnees de reference (${mode}) : ${report.plans} plan(s), ${report.rejectionReasons} motif(s), ` +
      `${report.layouts} gabarit(s), ${report.accessories} accessoire(s) crees.`,
  );
  return report;
}

