import "server-only";

import { Logger } from "@workspace/logger";

import { getNewestProductIds } from "@/lib/bigcommerce/featured";
import { productToCardProps } from "@/lib/bigcommerce/product-card";
import { getProductDetail, getProductDetailById } from "./fetch-product";
import type { ProductCardProps } from "./product-card";

/** How many products a Featured Products block falls back to. */
const FEATURED_FALLBACK_COUNT = 4;

const logger = new Logger("FeaturedCards");

/** One warning per handle per process; the block refetches on every mount. */
const warnedHandles = new Set<string>();

function warnOnce(unresolved: string[]) {
  const fresh = unresolved.filter((handle) => !warnedHandles.has(handle));
  if (fresh.length === 0) {
    return;
  }
  // ponytail: the public cards route takes any handle, so the set is emptied
  // when it gets big. An LRU, if repeat warnings ever become a nuisance.
  if (warnedHandles.size > 500) {
    warnedHandles.clear();
  }
  for (const handle of fresh) {
    warnedHandles.add(handle);
  }
  // Quoted with JSON.stringify so a handle off the URL cannot forge a log line.
  logger.warn(
    `Featured Products dropped picks that resolve to no product: ${fresh.map((handle) => JSON.stringify(handle)).join(", ")}. Each one is hidden, deleted or moved in BigCommerce, or is not a bare product handle.`
  );
}

export type FeaturedCards = {
  cards: ProductCardProps[];
  /** Picked handles that resolved to no product. An outage is not one. */
  unresolved: string[];
};

/**
 * Cards for one Featured Products block.
 *
 * Lives here rather than in the page because two callers need it:
 * `pagebuilder-data.server.ts` resolves it while the page renders, so the row
 * ships as real HTML and works without JavaScript, and
 * `/api/featured-products/cards` re-resolves it once the block hydrates so a
 * prerendered row cannot outlive the catalog it describes.
 *
 * The full `ProductDetail` read, not the lean card fragment, because these
 * cards carry swatches, sizes, badges and a hover add-to-cart — all of which
 * live on options, variants and metafields. One request per product; the block
 * shows four.
 *
 * ponytail: a handle-keyed batch read would make the picked case one request
 * instead of four. `site.products` takes entityIds only, so that needs Sanity
 * to carry the BigCommerce id — which is exactly what the schema swap adds.
 */
export async function featuredCards(handles: string[]): Promise<FeaturedCards> {
  const unresolved: string[] = [];
  const products = await (handles.length > 0
    ? Promise.all(handles.map((handle) => getProductDetail([handle]))).then(
        (routes) =>
          routes.map(({ node, unavailable }, index) => {
            // A refused read is an outage, which `getProductDetail` already logs.
            if (!(node || unavailable)) {
              unresolved.push(handles[index] as string);
            }
            return node;
          })
      )
    : getNewestProductIds(FEATURED_FALLBACK_COUNT).then((ids) =>
        Promise.all(ids.map(getProductDetailById))
      ));

  warnOnce(unresolved);

  // A handle that no longer resolves drops out here rather than rendering a
  // card that links to a 404 — which is exactly what a hidden product did.
  return {
    cards: products.flatMap((product) =>
      product ? [productToCardProps(product)] : []
    ),
    unresolved,
  };
}
