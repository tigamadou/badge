import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
}));
vi.mock("@/components/notifications/NotificationBell", () => ({
  NotificationBell: ({ scope }: { scope: unknown }) => (
    <span data-testid="bell" data-scope={JSON.stringify(scope)} />
  ),
}));

vi.mock("@/components/page-docs/PageDocButton", () => ({
  PageDocButton: () => <i data-testid="doc-button" />,
}));

vi.mock("@/components/maintenance/MaintenanceBanner", () => ({
  MaintenanceBanner: () => <div data-testid="maintenance-banner" />,
}));

import { StaffShell } from "@/components/staff/StaffShell";
import { systemRolePermissions } from "@/lib/permissions";
import { OrgShell } from "@/components/admin/OrgShell";
import { EventShell } from "@/components/event/EventShell";

function noDarkClasses(html: string) {
  for (const banned of ["text-white", "text-slate-300", "text-slate-400", "hover:bg-white/10"]) {
    expect(html).not.toContain(banned);
  }
}

function bellScope(html: string): unknown {
  const m = /data-scope="([^"]*)"/.exec(html);
  return JSON.parse(m![1].replaceAll("&quot;", '"'));
}

const user = { name: "Awa Diallo", email: "awa@x.test" };
const org = { id: "o1", name: "Acme", slug: "acme" };
const event = {
  id: "e1",
  title: "Salon",
  slug: "salon",
  date: new Date("2026-10-01"),
  archived: false,
  registrationOpen: true,
};

describe("StaffShell", () => {
  const html = renderToStaticMarkup(
    <StaffShell user={{ ...user, roleName: "Administrateur" }} permissions={systemRolePermissions("STAFF_ADMIN")} pendingPrintRequests={2}>
      <p>x</p>
    </StaffShell>,
  );

  it("place la cloche en portée platform", () => {
    expect(bellScope(html)).toEqual({ kind: "platform" });
  });

  it("affiche l'entrée Commandes avec son compteur", () => {
    expect(html).toContain("Commandes");
    expect(html).toContain('aria-label="2 en attente"');
  });

  it("ajoute les entrées Notifications et Emails", () => {
    expect(html).toContain('href="/platform/notifications"');
    expect(html).toContain('href="/platform/jobs"');
    expect(html).toContain("Emails");
  });

  it("ordonne les groupes Impression puis Plateforme", () => {
    const at = (t: string) => html.indexOf(t);
    expect(at("Impression")).toBeGreaterThan(-1);
    expect(at("Impression")).toBeLessThan(at("Commandes"));
    expect(at("Commandes")).toBeLessThan(at("Planches"));
    expect(at("Planches")).toBeLessThan(at("Gabarits"));
    expect(at("Gabarits")).toBeLessThan(at("Catalogue"));
    expect(at("Catalogue")).toBeLessThan(at(">Plateforme<"));
    expect(at(">Plateforme<")).toBeLessThan(at("Emails"));
    expect(at("Emails")).toBeLessThan(at("Paramètres"));
    expect(at("Paramètres")).toBeLessThan(at("Journal"));
  });

  it("affiche l'avatar à initiales", () => {
    expect(html).toContain(">AD</span>");
    expect(html).toContain("width:30px");
  });
});

describe("OrgShell", () => {
  const html = renderToStaticMarkup(
    <OrgShell org={org} user={{ ...user, isStaff: false }} orgs={[org]} permissions={[...systemRolePermissions("AUDITOR")]}>
      <p>x</p>
    </OrgShell>,
  );

  it("place la cloche en portée org", () => {
    expect(bellScope(html)).toEqual({ kind: "org", orgId: "o1" });
  });

  it("ajoute l'entrée Notifications et l'avatar", () => {
    expect(html).toContain('href="/org/o1/notifications"');
    expect(html).toContain(">AD</span>");
  });
});

describe("EventShell", () => {
  const html = renderToStaticMarkup(
    <EventShell org={org} event={event} permissions={[...systemRolePermissions("ADMIN")]} isStaffMode={false} user={user}>
      <p>x</p>
    </EventShell>,
  );

  it("place la cloche en portée event", () => {
    expect(bellScope(html)).toEqual({ kind: "event", eventId: "e1" });
  });

  it("ajoute l'entrée Notifications et l'avatar", () => {
    expect(html).toContain('href="/event/e1/notifications"');
    expect(html).toContain(">AD</span>");
  });
});

describe("menu clair des shells d'évènement", () => {
  const sidebarHtml = (node: React.ReactElement) => renderToStaticMarkup(node);

  it("EventShell : titre marine, organisation grise, bandeau staff marine", () => {
    const html = sidebarHtml(
      <EventShell org={org} event={event} permissions={[...systemRolePermissions("ADMIN")]} isStaffMode={true} user={user}>
        <p>x</p>
      </EventShell>,
    );
    expect(html).toMatch(/<div class="[^"]*text-navy[^"]*">Salon<\/div>/);
    expect(html).toContain("text-nav-muted");
    // Bandeau staff : bande marine, texte blanc (seul usage de text-white).
    expect(html).toMatch(/class="bg-navy[^"]*text-white[^"]*"[^>]*>\s*<strong/);
    expect(html).not.toContain("bg-amber-50");
    expect(html).not.toContain("text-slate-300 hover:bg-white/10");
  });
});

describe("lien Voir le site", () => {
  const before = (html: string) => {
    const bell = html.indexOf('data-testid="bell"');
    const link = html.indexOf('aria-label="Voir le site"');
    expect(bell).toBeGreaterThan(-1);
    expect(link).toBeGreaterThan(bell);
    return link;
  };

  it("StaffShell : après la cloche, avant le nom", () => {
    const html = renderToStaticMarkup(
      <StaffShell user={{ ...user, roleName: "Observateur" }} permissions={systemRolePermissions("STAFF_OBSERVER")} pendingPrintRequests={0}>
        <p>x</p>
      </StaffShell>,
    );
    expect(before(html)).toBeLessThan(html.indexOf(user.name));
  });

  it("OrgShell : après la cloche", () => {
    const html = renderToStaticMarkup(
      <OrgShell org={org} user={{ ...user, isStaff: false }} orgs={[org]} permissions={[...systemRolePermissions("OWNER")]}>
        <p>x</p>
      </OrgShell>,
    );
    before(html);
  });

  it("EventShell : après la cloche", () => {
    const html = renderToStaticMarkup(
      <EventShell org={org} event={event} permissions={[...systemRolePermissions("VIEWER")]} isStaffMode={false} user={user}>
        <p>x</p>
      </EventShell>,
    );
    before(html);
  });
});

describe("ancrage de la documentation", () => {
  it("StaffShell : plus de lien Documentation, bouton avant la cloche", () => {
    const html = renderToStaticMarkup(
      <StaffShell user={{ ...user, roleName: "Observateur" }} permissions={systemRolePermissions("STAFF_OBSERVER")} pendingPrintRequests={0}>
        <p>x</p>
      </StaffShell>,
    );
    expect(html).not.toContain('href="/platform/docs"');
    expect(html.indexOf('data-testid="doc-button"')).toBeGreaterThan(-1);
    expect(html.indexOf('data-testid="doc-button"')).toBeLessThan(html.indexOf('data-testid="bell"'));
  });

  it.each(["OWNER", "MANAGER", "AUDITOR"] as const)("OrgShell %s : plus de lien Documentation", (role) => {
    const html = renderToStaticMarkup(
      <OrgShell org={org} user={{ ...user, isStaff: false }} orgs={[org]} permissions={[...systemRolePermissions(role)]}>
        <p>x</p>
      </OrgShell>,
    );
    expect(html).not.toContain('href="/org/o1/docs"');
    expect(html.indexOf('data-testid="doc-button"')).toBeGreaterThan(-1);
    expect(html.indexOf('data-testid="doc-button"')).toBeLessThan(html.indexOf('data-testid="bell"'));
  });

  it("EventShell : plus de lien Documentation, bouton avant la cloche", () => {
    const html = renderToStaticMarkup(
      <EventShell org={org} event={event} permissions={[...systemRolePermissions("VIEWER")]} isStaffMode={false} user={user}>
        <p>x</p>
      </EventShell>,
    );
    expect(html).not.toContain('href="/event/e1/docs"');
    expect(html.indexOf('data-testid="doc-button"')).toBeGreaterThan(-1);
    expect(html.indexOf('data-testid="doc-button"')).toBeLessThan(html.indexOf('data-testid="bell"'));
  });
});

describe("bandeau de maintenance et lien Voir le site", () => {
  const staff = () => (
    <StaffShell user={{ ...user, roleName: "Administrateur" }} permissions={systemRolePermissions("STAFF_ADMIN")} pendingPrintRequests={0}>
      x
    </StaffShell>
  );
  const orgShell = () => (
    <OrgShell org={org} user={{ ...user, isStaff: false }} orgs={[org]} permissions={[...systemRolePermissions("OWNER")]}>
      x
    </OrgShell>
  );
  const eventShell = () => (
    <EventShell
      org={org}
      event={event}
      permissions={[...systemRolePermissions("ADMIN")]}
      isStaffMode={false}
      user={{ ...user, isStaff: false }}
    >
      x
    </EventShell>
  );

  it.each([
    ["StaffShell", staff],
    ["OrgShell", orgShell],
    ["EventShell", eventShell],
  ])("%s : bandeau au-dessus de l'en-tête, Voir le site conservé", (_n, make) => {
    const html = renderToStaticMarkup(make());
    expect(html).toContain('data-testid="maintenance-banner"');
    expect(html).toContain('aria-label="Voir le site"');
    expect(html.indexOf("maintenance-banner")).toBeLessThan(html.indexOf('aria-label="Voir le site"'));
  });
});
