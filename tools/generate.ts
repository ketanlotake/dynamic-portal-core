/**
 * pnpm generate — writes the files that describe the configuration language, from the code:
 *   schema/*.schema.json   JSON Schemas (VS Code + AI agents get every valid key and value)
 *   docs/catalogue.md      component catalogue for people and AI
 * Never edit these by hand; change packages/engine/src/schema/ or catalogue.ts and re-run.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import {
    MenuFileSchema,
    OfferingSchema,
    OverrideSchema,
    ProductSchema,
    ScreenSchema,
    TenantSchema,
    FlowSchema,
    catalogue,
    commonProps,
    inputProps,
    patchProps,
    propSchema,
    propsOf,
    type ComponentSpec,
    type ComponentType,
    type PropSpec,
} from '@portal/engine';
import { repo } from './lib.ts';

type Json = Record<string, unknown>;

/** How the catalogue names what a property holds. */
const typeText = (p: PropSpec) => p.type ?? p.oneOf.map((v) => `"${v}"`).join(' | ');

/** JSON Schema of one property. Shared parts (Rule, Expression…) stay `$ref`s to the file's own `$defs`. */
function propJson(prop: PropSpec): Json {
    const { properties } = z.toJSONSchema(z.object({ prop: propSchema(prop) }), { io: 'input' });
    return { description: prop.description, ...(properties!.prop as Json) };
}

const children: Json = {
    description: 'Nested components.',
    type: 'array',
    items: { $ref: '#/$defs/Component' },
};

/** One strict JSON Schema branch per component type, so editors suggest only valid properties. */
function componentSchema(): Json {
    return {
        description: 'A component. `type` picks one of the catalogue entries (docs/catalogue.md).',
        oneOf: Object.entries(catalogue).map(([type, spec]: [string, ComponentSpec]) => {
            const props = Object.entries(propsOf(type as ComponentType));
            return {
                title: type,
                description: spec.description,
                type: 'object',
                properties: {
                    ...Object.fromEntries(props.map(([k, p]) => [k, propJson(p)])),
                    ...(spec.children ? { children } : {}),
                    type: { const: type },
                },
                required: props.filter(([, p]) => p.required).map(([k]) => k),
                additionalProperties: false,
            };
        }),
    };
}

/** What any type may have. The type of a patched component or shared section is in another file. */
const anyProps = Object.fromEntries(
    [...patchProps].map(([key, specs]) => [
        key,
        specs.length > 1 ? { anyOf: specs.map(propJson) } : propJson(specs[0]!),
    ]),
);

/** `{ "use": "<id>" }`: a shared section from config/sections/; other keys replace its own. */
const useSection: Json = {
    title: 'use',
    description: 'A shared section from config/sections/. Properties next to `use` replace its own.',
    type: 'object',
    properties: {
        use: { description: 'File name in config/sections/, without .json.', type: 'string' },
        id: { description: "Omitted = the shared section's id.", type: 'string' },
        ...anyProps,
        children,
    },
    required: ['use'],
    additionalProperties: false,
};

/** zod → JSON Schema, then swaps the generic Component definition for the catalogue one. */
function toJson(schema: z.ZodType): Json {
    const json = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as Json & {
        $defs?: Record<string, Json>;
    };
    if (json.$defs?.Component) {
        json.$defs.Component = componentSchema();
        (json.$defs.Component.oneOf as Json[]).push(useSection);
    }
    const patch = (json.properties as Record<string, Json> | undefined)?.patch?.additionalProperties as
        { properties: Record<string, Json> } | undefined;
    for (const [key, { description }] of Object.entries(patch ? anyProps : {}))
        if (description) patch!.properties[key] = { description, ...patch!.properties[key] };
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
    'flow.schema.json': FlowSchema,
};
for (const [name, schema] of Object.entries(files))
    await writeFile(path.join(out, name), JSON.stringify(toJson(schema), null, 2) + '\n');
// A shared section is one component: point at the screen schema's definition.
await writeFile(
    path.join(out, 'section.schema.json'),
    '{ "$ref": "./screen.schema.json#/$defs/Component" }\n',
);

// docs/catalogue.md
const row = (k: string, p: PropSpec) =>
    `| \`${k}\` | \`${typeText(p).replace(/\|/g, '\\|')}\` | ${p.required ? 'yes' : ''} | ${p.description.replace(/\|/g, '\\|')} |`;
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
