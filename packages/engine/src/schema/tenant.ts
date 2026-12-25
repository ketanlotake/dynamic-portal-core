import { z } from 'zod';
import { Id, RuleSchema } from './rules.ts';

const Colour = z.string().regex(/^#[0-9a-fA-F]{6}$/);

const BrandSchema = z
    .object({
        name: z.string(),
        primary: Colour,
        secondary: Colour,
        radius: z.number().min(0).max(24),
        logoText: z.string(),
        /** Page background, card surface, text, secondary text and line colours. */
        background: Colour,
        surface: Colour,
        text: Colour,
        mutedText: Colour,
        border: Colour,
        fontFamily: z.string(),
    })
    .partial()
    .strict();
export type Brand = z.infer<typeof BrandSchema>;

/** One file per tenant. `parent` makes it a sub-tenant that inherits brand, home and offering. */
export const TenantSchema = z
    .object({
        id: Id,
        parent: z.string().optional(),
        description: z.string().optional(),
        brand: BrandSchema.default({}),
        /** Tenant-level screen opened at /<tenant>. Omitted on a sub-tenant = same as its parent. */
        home: z.string().optional(),
    })
    .strict();
export type Tenant = z.infer<typeof TenantSchema>;

const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'dates are YYYY-MM-DD');

/**
 * What one tenant sells: config/offerings/<tenant>.json. A sub-tenant without its own file sells
 * what its nearest parent sells; with its own file it replaces that list.
 */
export const OfferingSchema = z
    .object({
        tenant: Id,
        description: z.string().optional(),
        /** In display order (A100 shows them in this order). */
        products: z
            .array(
                z
                    .object({
                        product: z.string(),
                        /** Tenant's own name / description for the product; default = the product's. */
                        name: z.string().optional(),
                        description: z.string().optional(),
                        /** Sold from / until this date (inclusive). Outside it the product is not offered. */
                        from: IsoDate.optional(),
                        until: IsoDate.optional(),
                    })
                    .strict(),
            )
            .min(1),
    })
    .strict();
export type Offering = z.infer<typeof OfferingSchema>;

export const ProductSchema = z
    .object({
        id: Id,
        name: z.string(),
        description: z.string().optional(),
        /** Screen opened when the product is chosen. */
        home: z.string(),
    })
    .strict();
export type Product = z.infer<typeof ProductSchema>;

/**
 * One menu entry: config/menu.json. The menu is built from this file alone (no screen is read).
 * `when` sees $tenant $tenants $product; pnpm check:config fails when an entry
 * is shown where its screen is not available.
 */
const MenuEntrySchema = z
    .object({
        screen: z.string(),
        label: z.string(),
        order: z.number().default(100),
        /** Start new work instead of continuing the one in progress (like an action's `fresh`). */
        fresh: z.boolean().default(false),
        when: RuleSchema.default(true),
    })
    .strict()
    .meta({ id: 'MenuEntry' });
export type MenuEntry = z.infer<typeof MenuEntrySchema>;
export const MenuFileSchema = z.array(MenuEntrySchema);

