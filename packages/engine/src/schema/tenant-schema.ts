import { z } from 'zod';
import { IdSchema, RuleSchema } from './rule-schema.ts';

const ColourSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'a colour is #rrggbb');

const BrandSchema = z
    .object({
        name: z.string(),
        primary: ColourSchema,
        secondary: ColourSchema,
        radius: z.number().min(0).max(24),
        logoText: z.string(),
        /** Page background, card surface, text, secondary text and line colours. */
        background: ColourSchema,
        surface: ColourSchema,
        text: ColourSchema,
        mutedText: ColourSchema,
        border: ColourSchema,
        fontFamily: z.string(),
    })
    .partial()
    .strict();
export type Brand = z.infer<typeof BrandSchema>;

/** One file per tenant. `parent` makes it a sub-tenant that inherits brand, home and offering. */
export const TenantSchema = z
    .object({
        id: IdSchema,
        parent: z
            .string()
            .optional()
            .describe('Makes it a sub-tenant that inherits brand, home, offering and overrides.'),
        description: z.string().optional(),
        brand: BrandSchema.default({}),
        home: z
            .string()
            .optional()
            .describe(
                'Tenant-level screen opened at /<tenant>. Omitted on a sub-tenant = same as its parent.',
            ),
    })
    .strict();
export type Tenant = z.infer<typeof TenantSchema>;

const IsoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'dates are YYYY-MM-DD');

/**
 * What one tenant sells: config/offerings/<tenant>.json. A sub-tenant without its own file sells
 * what its nearest parent sells; with its own file it replaces that list.
 */
export const OfferingSchema = z
    .object({
        tenant: IdSchema,
        description: z.string().optional(),
        products: z
            .array(
                z
                    .object({
                        product: z.string(),
                        name: z
                            .string()
                            .optional()
                            .describe("The tenant's own name for the product; default = the product's."),
                        description: z.string().optional(),
                        from: IsoDateSchema.optional().describe('First day it is sold.'),
                        until: IsoDateSchema.optional().describe('Last day it is sold.'),
                    })
                    .strict(),
            )
            .min(1)
            .describe('In display order (product selection shows them in this order).'),
    })
    .strict();
export type Offering = z.infer<typeof OfferingSchema>;

export const ProductSchema = z
    .object({
        id: IdSchema,
        name: z.string(),
        description: z.string().optional(),
        home: z.string().describe('Screen opened when the product is chosen.'),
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
        order: z.number().default(100).describe('Lowest first. Default 100.'),
        fresh: z
            .boolean()
            .default(false)
            .describe("Start new work instead of continuing the one in progress (like an action's `fresh`)."),
        when: RuleSchema.default(true).describe('Shown only when true; can read $tenant $tenants $product.'),
    })
    .strict()
    .meta({ id: 'MenuEntry' });
export type MenuEntry = z.infer<typeof MenuEntrySchema>;
export const MenuFileSchema = z.array(MenuEntrySchema);
