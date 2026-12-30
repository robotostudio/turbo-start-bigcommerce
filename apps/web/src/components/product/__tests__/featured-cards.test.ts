import { beforeEach, describe, expect, it, vi } from "vitest";

const { warn, getProductDetail, getProductDetailById, getNewestProductIds } =
  vi.hoisted(() => ({
    warn: vi.fn(),
    getProductDetail: vi.fn(),
    getProductDetailById: vi.fn(),
    getNewestProductIds: vi.fn(),
  }));

vi.mock("server-only", () => ({}));
vi.mock("@workspace/logger", () => ({
  Logger: class {
    warn = warn;
  },
}));
vi.mock("../fetch-product", () => ({ getProductDetail, getProductDetailById }));
vi.mock("@/lib/bigcommerce/featured", () => ({ getNewestProductIds }));
vi.mock("@/lib/bigcommerce/product-card", () => ({
  productToCardProps: (product: { slug: string }) => product,
}));

const OUTAGE = { node: null, redirectTo: null, unavailable: true };
const NOT_FOUND = { node: null, redirectTo: null, unavailable: false };

/** `cap` resolves, `down*` is refused by the storefront, the rest are gone. */
function resolve([handle = ""]: string[]) {
  if (handle.startsWith("down")) return Promise.resolve(OUTAGE);
  return Promise.resolve(
    handle === "cap" ? { ...NOT_FOUND, node: { slug: handle } } : NOT_FOUND
  );
}

let featuredCards: typeof import("../featured-cards").featuredCards;

beforeEach(async () => {
  // The already-warned set is module state, so each test gets a fresh module.
  vi.resetModules();
  vi.clearAllMocks();
  getProductDetail.mockImplementation(resolve);
  ({ featuredCards } = await import("../featured-cards"));
});

describe("featuredCards", () => {
  it("keeps the good pick and names the dropped one", async () => {
    await expect(featuredCards(["cap", "gone"])).resolves.toEqual({
      cards: [{ slug: "cap" }],
      unresolved: ["gone"],
    });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain('"gone"');
    expect(warn.mock.calls[0]?.[0]).not.toContain('"cap"');
  });

  it("names every pick when the whole row dropped", async () => {
    await expect(featuredCards(["gone", "hidden"])).resolves.toEqual({
      cards: [],
      unresolved: ["gone", "hidden"],
    });
    expect(warn.mock.calls[0]?.[0]).toContain('"gone", "hidden"');
  });

  it("does not report an outage as a missing product", async () => {
    await expect(featuredCards(["cap", "down"])).resolves.toEqual({
      cards: [{ slug: "cap" }],
      unresolved: [],
    });
    expect(warn).not.toHaveBeenCalled();
  });

  it("warns once when the same row is requested again", async () => {
    await featuredCards(["cap", "gone"]);
    await featuredCards(["cap", "gone"]);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("stays quiet on the no-picks fallback, even when one id is gone", async () => {
    getNewestProductIds.mockResolvedValue([1, 2]);
    getProductDetailById.mockImplementation((id: number) =>
      Promise.resolve(id === 1 ? { slug: "newest" } : null)
    );
    await expect(featuredCards([])).resolves.toEqual({
      cards: [{ slug: "newest" }],
      unresolved: [],
    });
    expect(warn).not.toHaveBeenCalled();
  });
});
