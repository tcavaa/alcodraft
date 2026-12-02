import { describe, expect, it } from "vitest";

import { storeNavFor } from "./nav";

const segments = (...args: Parameters<typeof storeNavFor>) => storeNavFor(...args).flatMap((g) => g.items.map((i) => i.segment));

describe("storeNavFor", () => {
  it("gives a presale user only the sales pages and their cash book", () => {
    expect(segments("presale")).toEqual(["operations", "orders", "customers", "products", "finance"]);
  });

  it("adds „დაფა“ when a super admin views as a presale user", () => {
    expect(segments("presale", true)).toEqual(["", "operations", "orders", "customers", "products", "finance"]);
  });

  it("keeps „პრისეილები“ for super admins only", () => {
    expect(segments("super_admin")).toContain("presale");
    expect(segments("user")).not.toContain("presale");
    expect(segments("user", true)).not.toContain("presale");
  });
});
