import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/**
 * "The editor picked nothing" and "every product the editor picked is gone"
 * reach this block as the same thing: an empty `productHandles`, because the
 * GROQ compacts a dangling reference away. Empty handles is what makes
 * `/api/featured-products/cards` answer with the four newest products in the
 * catalog — so a curated row silently became whatever shipped most recently,
 * under the editor's own heading.
 *
 * The second case is the guard rail: the automatic row is a documented feature
 * of this block, and a fix that killed it would be a worse bug than the one
 * being fixed.
 */

const useQuery = vi.fn();
vi.mock("@tanstack/react-query", () => ({
  useQuery: (options: unknown) => useQuery(options),
}));

vi.mock("@/components/product/product-card", () => ({
  ProductCard: ({ slug }: { slug: string }) => slug,
}));

// `null` until `<VisualEditing />` mounts, which the layout does in draft mode
// only. So `null` is a visitor and a boolean is an editor in preview.
const useIsPresentationTool = vi.fn<() => boolean | null>(() => null);
vi.mock("next-sanity/hooks", () => ({
  useIsPresentationTool: () => useIsPresentationTool(),
}));

const { FeaturedProducts } = await import("../featured-products");

const CARDS = [{ slug: "newest-hoodie" }];

describe("featured products block", () => {
  it("renders nothing rather than unrelated products when every pick dangles", () => {
    useQuery.mockReturnValue({
      data: { cards: CARDS, unresolved: [] },
      isPending: false,
    });

    const markup = renderToStaticMarkup(
      createElement(FeaturedProducts, {
        heading: "Editor's picks",
        // GROQ compacted four dead references down to nothing; the raw picks
        // are still on the block and are the only remaining evidence of them.
        productHandles: [],
        products: [{ _key: "a" }, { _key: "b" }, { _key: "c" }, { _key: "d" }],
      })
    );

    expect(markup).toBe("");
    expect(useQuery.mock.calls.at(-1)?.[0]).toMatchObject({ enabled: false });
  });

  it("still falls back to the newest products when the editor picked none", () => {
    useQuery.mockReturnValue({
      data: { cards: CARDS, unresolved: [] },
      isPending: false,
    });

    const markup = renderToStaticMarkup(
      createElement(FeaturedProducts, {
        heading: "Featured",
        productHandles: [],
        products: [],
      })
    );

    expect(markup).toContain("newest-hoodie");
    expect(useQuery.mock.calls.at(-1)?.[0]).toMatchObject({ enabled: true });
  });

  it("renders the picks that survived when only some dangled", () => {
    useQuery.mockReturnValue({
      data: { cards: CARDS, unresolved: [] },
      isPending: false,
    });

    const markup = renderToStaticMarkup(
      createElement(FeaturedProducts, {
        heading: "Featured",
        productHandles: ["wren-washed-cap"],
        products: [{ _key: "a" }, { _key: "b" }],
      })
    );

    expect(markup).toContain("newest-hoodie");
  });
});

describe("featured products preview notice", () => {
  const ref = (id: string) => ({ _key: id, _ref: id });

  function render(
    isPresentation: boolean | null,
    data: unknown,
    props: Parameters<typeof FeaturedProducts>[0]
  ) {
    useIsPresentationTool.mockReturnValue(isPresentation);
    useQuery.mockReturnValue({ data, isPending: false });
    return renderToStaticMarkup(createElement(FeaturedProducts, props));
  }

  const mixed = {
    productHandles: ["wren-washed-cap", "gone-tee"],
    products: [ref("a"), ref("b"), ref("c")],
  };
  const mixedData = { cards: CARDS, unresolved: ["gone-tee"] };

  it("counts missing products and dangling references together", () => {
    const markup = render(true, mixedData, mixed);

    expect(markup).toContain("newest-hoodie");
    expect(markup).toContain(
      "Preview only: 2 of 3 picks not shown (gone-tee, 1 deleted)"
    );
  });

  it("shows in draft mode outside the Studio too", () => {
    expect(render(false, mixedData, mixed)).toContain("not shown");
  });

  it("never shows to a visitor", () => {
    const markup = render(null, mixedData, mixed);

    expect(markup).toContain("newest-hoodie");
    expect(markup).not.toContain("not shown");
    expect(markup).not.toContain("gone-tee");
  });

  it("shows when every handle resolved to nothing", () => {
    const props = { productHandles: ["gone-tee"], products: [ref("a")] };
    const data = { cards: [], unresolved: ["gone-tee"] };

    expect(render(true, data, props)).toContain(
      "Preview only: 1 of 1 picks not shown (gone-tee)"
    );
    expect(render(null, data, props)).toBe("");
  });

  it("shows when every reference dangles", () => {
    const props = { productHandles: [], products: [ref("a"), ref("b")] };

    expect(render(true, undefined, props)).toContain(
      "Preview only: 2 of 2 picks not shown (2 deleted)"
    );
    expect(render(null, undefined, props)).toBe("");
  });

  it("ignores an array item the editor has not filled in yet", () => {
    const markup = render(
      true,
      { cards: CARDS, unresolved: [] },
      {
        productHandles: ["wren-washed-cap"],
        products: [ref("a"), { _key: "b" }],
      }
    );

    expect(markup).not.toContain("not shown");
  });
});
