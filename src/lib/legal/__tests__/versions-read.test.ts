import { describe, it, expect } from "vitest";
import {
  getCurrentVersion,
  getRequiredVersion,
  getUpcomingVersion,
  getVersion,
  listVersions,
} from "@/lib/legal/versions-read";
import { makeLegalVersion } from "@/test/factories";

const now = new Date("2026-12-06T12:00:00Z");
const past = new Date("2026-12-01T00:00:00Z");
const future = new Date("2026-12-20T00:00:00Z");

describe("versions-read", () => {
  it("renvoie null et [] sans version", async () => {
    expect(await getCurrentVersion("terms", now)).toBeNull();
    expect(await getUpcomingVersion("terms", now)).toBeNull();
    expect(await getRequiredVersion("terms", now)).toBeNull();
    expect(await getVersion("terms", 1)).toBeNull();
    expect(await listVersions("terms")).toEqual([]);
  });

  it("la version en vigueur est le plus grand numéro avec effectiveAt <= now", async () => {
    await makeLegalVersion("privacy", { number: 1, effectiveAt: new Date("2026-12-03T00:00:00Z") });
    await makeLegalVersion("privacy", { number: 2, effectiveAt: new Date("2026-12-02T00:00:00Z") });
    expect((await getCurrentVersion("privacy", now))?.number).toBe(2);
  });

  it("effectiveAt === now : en vigueur", async () => {
    await makeLegalVersion("privacy", { effectiveAt: now });
    expect((await getCurrentVersion("privacy", now))?.number).toBe(1);
    expect(await getUpcomingVersion("privacy", now)).toBeNull();
  });

  it("une version à venir n'est pas en vigueur mais à venir", async () => {
    await makeLegalVersion("privacy", { number: 1, effectiveAt: past });
    await makeLegalVersion("privacy", { number: 2, effectiveAt: future });
    expect((await getCurrentVersion("privacy", now))?.number).toBe(1);
    expect((await getUpcomingVersion("privacy", now))?.number).toBe(2);
  });

  it("une version annulée n'est ni en vigueur ni à venir", async () => {
    await makeLegalVersion("privacy", { number: 1, effectiveAt: past });
    await makeLegalVersion("privacy", { number: 2, effectiveAt: past, cancelledAt: past });
    await makeLegalVersion("privacy", { number: 3, effectiveAt: future, cancelledAt: past });
    expect((await getCurrentVersion("privacy", now))?.number).toBe(1);
    expect(await getUpcomingVersion("privacy", now)).toBeNull();
  });

  it("getRequiredVersion : dernière MAJOR/INITIAL en vigueur, hors MINOR, annulées et à venir", async () => {
    await makeLegalVersion("terms", { number: 1, change: "INITIAL", effectiveAt: past });
    await makeLegalVersion("terms", { number: 2, change: "MAJOR", effectiveAt: past });
    await makeLegalVersion("terms", { number: 3, change: "MINOR", effectiveAt: past });
    await makeLegalVersion("terms", { number: 4, change: "MAJOR", effectiveAt: past, cancelledAt: past });
    await makeLegalVersion("terms", { number: 5, change: "MAJOR", effectiveAt: future });
    expect((await getRequiredVersion("terms", now))?.number).toBe(2);
  });

  it("getRequiredVersion : null pour un document sans acceptation", async () => {
    await makeLegalVersion("privacy", { change: "MAJOR", effectiveAt: past });
    expect(await getRequiredVersion("privacy", now)).toBeNull();
  });

  it("getVersion trouve une annulée et renvoie null pour un numéro absent ou une autre clé", async () => {
    await makeLegalVersion("terms", { number: 1, cancelledAt: past });
    expect((await getVersion("terms", 1))?.cancelledAt).not.toBeNull();
    expect(await getVersion("terms", 2)).toBeNull();
    expect(await getVersion("privacy", 1)).toBeNull();
  });

  it("listVersions : numéro décroissant, annulées comprises, isolée par clé", async () => {
    await makeLegalVersion("terms");
    await makeLegalVersion("terms", { cancelledAt: past });
    await makeLegalVersion("terms");
    await makeLegalVersion("cookies");
    expect((await listVersions("terms")).map((x) => x.number)).toEqual([3, 2, 1]);
    expect(await listVersions("cookies")).toHaveLength(1);
  });

  it("utilise l'heure courante par défaut", async () => {
    await makeLegalVersion("terms");
    await makeLegalVersion("terms", { effectiveAt: new Date(Date.now() + 86_400_000) });
    expect((await getCurrentVersion("terms"))?.number).toBe(1);
    expect((await getUpcomingVersion("terms"))?.number).toBe(2);
    expect((await getRequiredVersion("terms"))?.number).toBe(1);
  });
});
