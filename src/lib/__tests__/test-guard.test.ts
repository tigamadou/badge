import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { assertTestDatabase } from "@/test-guard";

describe("assertTestDatabase", () => {
  // Isole les tests de l'AGENT_LOT de l'environnement (présent dans la stack d'un agent).
  beforeEach(() => vi.stubEnv("AGENT_LOT", ""));
  afterEach(() => vi.unstubAllEnvs());

  it("accepte une base dont le nom finit par _test", () => {
    expect(() => assertTestDatabase("mysql://root:password@mysql:3306/badge_test")).not.toThrow();
    expect(() => assertTestDatabase("mysql://root:password@host.docker.internal:33060/badge_2a_test")).not.toThrow();
  });

  it("refuse une base de dev ou une URL absente", () => {
    expect(() => assertTestDatabase("mysql://root:password@mysql:3306/badge")).toThrow(/badge/);
    expect(() => assertTestDatabase("mysql://root:password@mysql:3306/badge_2a")).toThrow();
    expect(() => assertTestDatabase("mysql://root:password@mysql:3306/badge_test_old")).toThrow();
    expect(() => assertTestDatabase(undefined)).toThrow();
    expect(() => assertTestDatabase("pas-une-url")).toThrow();
  });

  it("n'affiche jamais l'URL, qui peut contenir un mot de passe", () => {
    expect(() => assertTestDatabase("mysql://root:s3cret@mysql:3306/badge")).toThrow(/^(?![\s\S]*s3cret)/);
    expect(() => assertTestDatabase("s3cret-pas-une-url")).toThrow(/^(?![\s\S]*s3cret)/);
  });

  describe("avec AGENT_LOT", () => {
    const url = (db: string) => `mysql://root:password@mysql:3306/${db}`;

    it("n'accepte que la base de test du lot", () => {
      expect(() => assertTestDatabase(url("badge_a_b_test"), "a-b")).not.toThrow();
    });

    it("refuse badge_test, la base d'un autre lot et la base de dev du lot, en nommant la base attendue", () => {
      expect(() => assertTestDatabase(url("badge_test"), "a-b")).toThrow(/badge_a_b_test/);
      expect(() => assertTestDatabase(url("badge_autre_test"), "a-b")).toThrow(/badge_a_b_test/);
      expect(() => assertTestDatabase(url("badge_a_b"), "a-b")).toThrow(/badge_a_b_test/);
    });

    it("lit AGENT_LOT dans l'environnement par défaut", () => {
      vi.stubEnv("AGENT_LOT", "essai");
      expect(() => assertTestDatabase(url("badge_essai_test"))).not.toThrow();
      expect(() => assertTestDatabase(url("badge_test"))).toThrow(/badge_essai_test/);
    });

    it("traite un AGENT_LOT vide comme absent", () => {
      expect(() => assertTestDatabase(url("badge_test"), "")).not.toThrow();
    });
  });
});
