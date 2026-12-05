// Fabrique des surcharges SEO des pages publiques (écrit dans la vraie base de test).
import { faker } from "@faker-js/faker";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export function makeSitePage(key: string, data: Partial<Prisma.SitePageUncheckedCreateInput> = {}) {
  return prisma.sitePage.create({
    data: {
      key,
      title: faker.lorem.words(4),
      description: faker.lorem.sentence(),
      ...data,
    },
  });
}
