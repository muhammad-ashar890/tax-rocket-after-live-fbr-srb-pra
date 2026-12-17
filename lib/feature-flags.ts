/**
 * Feature flags for modules that ship in the tree but are not live yet.
 *
 * SALES_TAX_ENABLED gates the whole Sales Tax module at once: the pages under
 * /tax/sales-tax, their API routes, the server actions and the desktop-agent
 * bridge. Nothing is deleted when the flag is off — every file, table and code
 * path stays exactly as it is — the module is simply hidden from the UI and
 * refused server-side.
 *
 * How the value is decided:
 *
 *   NEXT_PUBLIC_TAXROCKET_SALES_TAX_ENABLED="true"   -> module on, everywhere.
 *   NEXT_PUBLIC_TAXROCKET_SALES_TAX_ENABLED="false"  -> module off, everywhere
 *        (set this in .env to preview the hidden state during local dev).
 *   unset -> ON outside production builds (local `next dev` and the
 *        verification suites keep exercising the real code paths), OFF in a
 *        `next build` + `next start` deployment — i.e. hidden by default on a
 *        live deployment, which is the fail-closed behaviour we want.
 *
 * The NEXT_PUBLIC_ prefix is what lets the two client components (dashboard
 * sidebar and filing wizard) read the same value: Next.js inlines it into the
 * browser bundle at build time, so set it in .env BEFORE `next build` and
 * rebuild when flipping the flag.
 */

const hasEnv = typeof process !== "undefined" && Boolean(process.env);

const explicitFlag = hasEnv
  ? process.env.NEXT_PUBLIC_TAXROCKET_SALES_TAX_ENABLED
  : undefined;

const nodeEnv = hasEnv ? process.env.NODE_ENV : undefined;

export const SALES_TAX_ENABLED: boolean =
  explicitFlag === "true"
    ? true
    : explicitFlag === "false"
      ? false
      : // No usable environment at all (a browser context without `process`):
        // fail closed and never render the module.
        hasEnv
        ? nodeEnv !== "production"
        : false;

/**
 * BUSINESS_FILING_ENABLED gates the Business income source (the
 * `subcategory_business` / "Business profit" filing) at once: the income-source
 * card in the wizard, the create-draft action, the business document-intake
 * server action and the business bank-flow detection. Nothing is deleted when
 * the flag is off — every file, table and code path stays exactly as it is —
 * the source is simply hidden from the UI and refused server-side.
 *
 * How the value is decided (mirrors SALES_TAX_ENABLED):
 *
 *   NEXT_PUBLIC_TAXROCKET_BUSINESS_FILING_ENABLED="true"   -> on, everywhere.
 *   NEXT_PUBLIC_TAXROCKET_BUSINESS_FILING_ENABLED="false"  -> off, everywhere.
 *   unset -> ON outside production builds (local `next dev` and the verification
 *        suites keep exercising the real code paths), OFF in a `next build` +
 *        `next start` deployment — i.e. hidden by default on a live deployment,
 *        which is the fail-closed behaviour we want while business is not live.
 *
 * The NEXT_PUBLIC_ prefix lets the wizard (a client component) read the same
 * value that the server actions use: Next.js inlines it into the browser bundle
 * at build time, so set it in .env BEFORE `next build` and rebuild when
 * flipping the flag.
 */

const businessFlag = hasEnv
  ? process.env.NEXT_PUBLIC_TAXROCKET_BUSINESS_FILING_ENABLED
  : undefined;

// Opt-in: the Business income source is hidden unless explicitly enabled. It is
// intentionally OFF by default in every environment (local dev, tests and
// production builds) because the feature is not live yet — set the variable to
// "true" and rebuild to turn it on. (This differs from SALES_TAX_ENABLED, which
// stays exercised in dev/test and only fails closed on a production build.)
export const BUSINESS_FILING_ENABLED: boolean = businessFlag === "true";
