/**
 * pnpm generate — writes the files that describe the configuration language, from the code:
 *   schema/*.schema.json   JSON Schemas (VS Code + AI agents get every valid key and value)
 *   docs/catalogue.md      component catalogue for people and AI
 * Never edit these by hand; change packages/engine/src/schema.ts or catalogue.ts and re-run.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import {
    MenuFileSchema,
    OfferingSchema,
    OverrideSchema,
    ProductSchema,
    RolesFileSchema,
    ScreenSchema,
    TenantSchema,
    FlowSchema,
    catalogue,
    commonProps,
    inputProps,
    type ComponentSpec,
    type PropSpec,
} from '@portal/engine';
import { repo } from './lib.ts';

type Json = Record<string, unknown>;

const ref = (id: string) => `#/$defs/${id}`;

/** JSON Schema of one property, from its catalogue type text. */
function propSchema(prop: PropSpec): Json {
    const base: Json = { description: prop.description };
    const t = prop.type;
    if (t === 'string') return { ...base, type: 'string' };
    if (t === 'number') return { ...base, type: 'number' };
    if (t === 'string[]') return { ...base, type: 'array', items: { type: 'string' } };
    if (t === 'boolean') return { ...base, type: 'boolean' };
    if (t === 'rule') return { ...base, $ref: ref('Rule') };
    if (t === 'expression') return { ...base, $ref: ref('Expression') };
    if (t === 'events') return { ...base, $ref: ref('Events') };
    if (t === 'optionsFrom') return { ...base, $ref: ref('OptionsFrom') };
    if (t === 'validation[]') return { ...base, type: 'array', items: { $ref: ref('Validation') } };
    if (t === 'component[]') return { ...base, type: 'array', items: { $ref: ref('Component') } };
    if (t.startsWith('"')) return { ...base, enum: t.split('|').map((v) => JSON.parse(v.trim())) };
    if (t.startsWith('{ value')) {
        return {
            ...base,
            type: 'array',
            items: {
                type: 'object',
                properties: { value: { type: 'string' }, label: { type: 'string' } },
                required: ['value', 'label'],
                additionalProperties: false,
            },
        };
    }
    if (t.startsWith('{ field')) {
        return {
            ...base,
            type: 'array',
            items: {
                type: 'object',
                properties: { field: { type: 'string' }, label: { type: 'string' } },
                required: ['field', 'label'],
                additionalProperties: false,
            },
        };
    }
    return base;
}

/** One strict JSON Schema branch per component type, so editors suggest only valid properties. */
function componentSchema(): Json {
    return {
        description:
            'A component. `type` picks one of the catalogue entries (docs/catalogue.md); `use` a shared section.',
        oneOf: [
            {
                title: 'use',
                description:
                    'A shared section from config/sections/<use>.json; other keys here replace its own.',
                type: 'object',
                properties: { use: { type: 'string' } },
                required: ['use'],
                not: { required: ['type'] },
            },
            ...Object.entries(catalogue).map(([type, spec]: [string, ComponentSpec]) => {
                const props: Record<string, PropSpec> = {
                    ...commonProps,
                    ...(spec.kind === 'input' ? inputProps : {}),
                    ...(spec.children
                        ? { children: { type: 'component[]', description: 'Nested components.' } }
                        : {}),
                    ...spec.props,
                };
                return {
                    title: type,
                    description: spec.description,
                    type: 'object',
                    properties: {
                        ...Object.fromEntries(Object.entries(props).map(([k, p]) => [k, propSchema(p)])),
                        type: { const: type },
                    },
                    required: [
                        'id',
                        'type',
                        ...Object.entries(spec.props)
                            .filter(([, p]) => p.required)
                            .map(([k]) => k),
                    ],
                    additionalProperties: false,
                };
            }),
        ],
    };
}

/** zod → JSON Schema, then swaps the generic Component definition for the catalogue one. */
function toJson(schema: z.ZodType): Json {
    const json = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as Json & {
        $defs?: Record<string, Json>;
    };
    if (json.$defs?.Component) json.$defs.Component = componentSchema();
    return json;
}

const out = path.join(repo, 'schema');
await mkdir(out, { recursive: true });
const files: Record<string, z.ZodType> = {
    'screen.schema.json': ScreenSchema,
    'override.schema.json': OverrideSchema,
    'tenant.schema.json': TenantSchema,
    'product.schema.json': ProductSchema,
    'offering.schema.json': OfferingSchema,
    'menu.schema.json': MenuFileSchema,
    'roles.schema.json': RolesFileSchema,
    'flow.schema.json': FlowSchema,
};
for (const [name, schema] of Object.entries(files))
    await writeFile(path.join(out, name), JSON.stringify(toJson(schema), null, 2) + '\n');
// A shared section is one component: point at the screen schema's definition instead of copying it.
await writeFile(
    path.join(out, 'section.schema.json'),
    JSON.stringify({ $ref: './screen.schema.json#/$defs/Component' }, null, 2) + '\n',
);

// docs/catalogue.md
const row = (k: string, p: PropSpec) =>
    `| \`${k}\` | \`${p.type.replace(/\|/g, '\\|')}\` | ${p.required ? 'yes' : ''} | ${p.description.replace(/\|/g, '\\|')} |`;
const head = ['| Property | Type | Required | Meaning |', '| --- | --- | --- | --- |'];
const md = [
    '# Component catalogue',
    '',
    '> Generated by `pnpm generate` from `packages/engine/src/catalogue.ts`. Do not edit.',
    '',
    'Every component in a screen or override uses one of these types. `pnpm check:config` rejects any other type or property.',
    '',
    '## Properties of every component',
    '',
    ...head,
    ...Object.entries(commonProps).map(([k, p]) => row(k, p)),
    '',
    '## Extra properties of every input',
    '',
    ...head,
    ...Object.entries(inputProps).map(([k, p]) => row(k, p)),
    '',
];
for (const kind of ['layout', 'display', 'input'] as const) {
    md.push(`## ${kind[0]!.toUpperCase()}${kind.slice(1)} types`, '');
    for (const [type, spec] of Object.entries(catalogue) as [string, ComponentSpec][]) {
        if (spec.kind !== kind) continue;
        md.push(`### \`${type}\``, '', `${spec.description}${spec.children ? ' Takes `children`.' : ''}`, '');
        if (Object.keys(spec.props).length)
            md.push(...head, ...Object.entries(spec.props).map(([k, p]) => row(k, p)), '');
    }
}
await mkdir(path.join(repo, 'docs'), { recursive: true });
await writeFile(path.join(repo, 'docs', 'catalogue.md'), md.join('\n'));
console.log(`Generated ${Object.keys(files).length} schemas in schema/ and docs/catalogue.md.`);
