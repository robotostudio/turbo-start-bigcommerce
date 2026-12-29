import type { CatalogProduct } from "@/lib/bigcommerce/catalog";
import type { ProductCardProps } from "./product/product-card";

/**
 * Server-resolved catalog data for the page-builder blocks that would otherwise
 * ship a grid of skeletons and fetch their products from the browser.
 *
 * The types live here, apart from the resolver, because both ends need them:
 * the resolver is behind `import "server-only"`, and the blocks that consume
 * the result are `"use client"`. A client component importing the resolver —
 * even for a type — is one careless `import` away from pulling a BigCommerce
 * token into the browser bundle, so the boundary is a separate module rather
 * than a convention.
 *
 * Every seed carries the identity of the request it answers (`queryKey`,
 * `handle`). React Query still owns the data once the page hydrates, and seeded
 * data attached to a key the server did not actually render paints the wrong
 * products for a beat before the refetch corrects it — the same trap
 * `collection-products.tsx` documents. Consumers must compare before they seed.
 */

/** What `featuredCards()` returns and `/api/featured-products/cards` serves. */
export type FeaturedCards = {
  cards: ProductCardProps[];
  /** Picked handles that resolved to no product. An outage is not one. */
  unresolved: string[];
};

export type FeaturedProductsSeed = {
  readonly _type: "featuredProducts";
  /**
   * The block's handles joined with commas, exactly as the block builds the
   * second element of its `["featured-products-cards", …]` query key — stega
   * markers and all, since those ride along in the block's own props too.
   * Empty string means the block picked nothing and the server resolved the
   * newest products instead, which is what the client path does as well.
   */
  readonly queryKey: string;
  /** Empty means every handle resolved to nothing; the block renders null. */
  readonly cards: ProductCardProps[];
};

export type LayersShowcaseSeed = {
  readonly _type: "layersShowcase";
  /** The block's `productHandle`, as its `["product", handle]` key spells it. */
  readonly handle: string;
  /** Null means the handle no longer resolves — the same answer the route gives. */
  readonly product: CatalogProduct | null;
};

export type PageBuilderBlockSeed = FeaturedProductsSeed | LayersShowcaseSeed;

/**
 * Resolved seeds keyed by block `_key` — values, deliberately not promises.
 *
 * `PageBuilder` is `"use client"`, so anything handed to it crosses the RSC
 * boundary. A promise sent across is re-created on the other side from the
 * flight stream and is *not* settled at first render, so `use()` on it always
 * suspends and React renders the boundary's fallback — which here is the block
 * without its seed, i.e. its skeleton grid. That fallback goes into the shell
 * and the real markup into a trailing `<div hidden>`, swapped in by an `$RC`
 * call; with JavaScript off the swap never happens and the skeletons are what
 * the visitor keeps. A static prerender behaves exactly the same way — it emits
 * `<!--$?--><template id="B:0">` rather than waiting for the boundary.
 *
 * Resolving server-side and passing plain values is what removes the boundary
 * altogether, so the cards are in the initial HTML. A block absent from the map
 * needs no catalog read; a `null` entry is a read that failed, and that block
 * falls back to fetching from the browser as before.
 */
export type PageBuilderData = Record<string, PageBuilderBlockSeed | null>;

/**
 * The shape the resolver needs off a page-builder block, structural rather than
 * the generated union, so home-page and slug-page blocks both pass without the
 * two result types having to agree on anything else.
 */
export type ResolvablePageBuilderBlock = {
  readonly _key: string;
  readonly _type: string;
  readonly productHandles?: (string | null)[] | null;
  readonly productHandle?: string | null;
};
