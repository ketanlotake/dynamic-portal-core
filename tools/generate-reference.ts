/**
 * pnpm generate — writes the files that describe the configuration language, from the code:
 *   schema/*.schema.json   JSON Schemas (VS Code + AI agents get every valid key and value)
 *   docs/catalogue.md      component catalogue for people and AI
 * Never edit these by hand; change packages/engine/src/schema/ or component-catalogue.ts and re-run.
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
    componentCatalogue,
    componentIdPattern,
    commonProperties,
    inputProperties,
    patchableProperties,
    propertySchema,
    propertiesOf,
    type ComponentDefinition,
    type ComponentType,
    type PropertyDefinition,
} from '@portal/engine';
import { repoRoot } from './tool-helpers.ts';

type Json = Record<string, unknown>;

/** How the catalogue names what a property holds. */
const describePropertyType = (p: PropertyDefinition) => p.type ?? p.oneOf.map((v) => `"${v}"`).join(' | ');

/** JSON Schema of one property. Shared parts (Rule, Expression…) stay `$ref`s to the file's own `$defs`. */
function propertyJsonSchema(prop: PropertyDefinition): Json {
    const { properties } = z.toJSONSchema(z.object({ prop: propertySchema(prop) }), { io: 'input' });
    return { description: prop.description, ...(properties!.prop as Json) };
}

/** One strict JSON Schema branch per component type, so editors suggest only valid properties. */
function componentJsonSchema(): Json {
    return {
        description: 'A component. `type` picks one of the catalogue entries (docs/catalogue.md).',
        oneOf: Object.entries(componentCatalogue).map(([type, spec]: [string, ComponentDefinition]) => {
            const props = Object.entries(propertiesOf(type as ComponentType));
            const children: Json = {
                description: 'Nested components.',
                type: 'array',
                items: { $ref: '#/$defs/Component' },
            };
            return {
                title: type,
                description: spec.description,
                type: 'object',
                properties: {
                    ...Object.fromEntries(props.map(([k, p]) => [k, propertyJsonSchema(p)])),
                    ...(spec.children ? { children } : {}),
                    id: { ...propertyJsonSchema(commonProperties.id), pattern: componentIdPattern.source },
                    type: { const: type },
                },
                // Exactly one of the two, as check:config says.
                ...('optionsFrom' in spec.props
                    ? { oneOf: ['options', 'optionsFrom'].map((key) => ({ required: [key] })) }
                    : {}),
                required: props.filter(([, p]) => p.required).map(([k]) => k),
                additionalProperties: false,
            };
        }),
    };
}

/** `{ "use": "<id>" }`: a shared section from config/sections/; other keys replace its own. */
const sectionReferenceSchema: Json = {
    type: 'object',
    properties: { use: { type: 'string' } },
    required: ['use'],
    not: { required: ['type'] },
};

/** zod → JSON Schema, then swaps the generic Component definition for the catalogue one. */
function toJsonSchema(schema: z.ZodType): Json {
    const json = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as Json & {
        $defs?: Record<string, Json>;
    };
    if (json.$defs?.Component) {
        json.$defs.Component = componentJsonSchema();
        (json.$defs.Component.oneOf as Json[]).push(sectionReferenceSchema);
    }
    const patch = (json.properties as Record<string, Json> | undefined)?.patch?.additionalProperties as
        { properties: Record<string, Json> } | undefined;
    for (const [key, [spec]] of patch ? patchableProperties : [])
        patch!.properties[key] = { description: spec!.description, ...patch!.properties[key] };
    return json;
}

const schemaFolder = path.join(repoRoot, 'schema');
await mkdir(schemaFolder, { recursive: true });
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
    await writeFile(path.join(schemaFolder, name), JSON.stringify(toJsonSchema(schema), null, 2) + '\n');
// A shared section is one component: point at the screen schema's definition.
await writeFile(
    path.join(schemaFolder, 'section.schema.json'),
    '{ "$ref": "./screen.schema.json#/$defs/Component" }\n',
);

// docs/catalogue.md
const tableRow = (k: string, p: PropertyDefinition) =>
    `| \`${k}\` | \`${describePropertyType(p).replace(/\|/g, '\\|')}\` | ${p.required ? 'yes' : ''} | ${p.description.replace(/\|/g, '\\|')} |`;
const tableHeader = ['| Property | Type | Required | Meaning |', '| --- | --- | --- | --- |'];
const catalogueLines = [
    '# Component catalogue',
    '',
    '> Generated by `pnpm generate` from `packages/engine/src/component-catalogue.ts`. Do not edit.',
    '',
    'Every component in a screen or override uses one of these types. `pnpm check:config` rejects any other type or property.',
    '',
    '## Properties of every component',
    '',
    ...tableHeader,
    ...Object.entries(commonProperties).map(([k, p]) => tableRow(k, p)),
    '',
    '## Extra properties of every input',
    '',
    ...tableHeader,
    ...Object.entries(inputProperties).map(([k, p]) => tableRow(k, p)),
    '',
];
for (const kind of ['layout', 'display', 'input'] as const) {
    catalogueLines.push(`## ${kind[0]!.toUpperCase()}${kind.slice(1)} types`, '');
    for (const [type, spec] of Object.entries(componentCatalogue) as [string, ComponentDefinition][]) {
        if (spec.kind !== kind) continue;
        catalogueLines.push(
            `### \`${type}\``,
            '',
            `${spec.description}${spec.children ? ' Takes `children`.' : ''}`,
            '',
        );
        if (Object.keys(spec.props).length)
            catalogueLines.push(
                ...tableHeader,
                ...Object.entries(spec.props).map(([k, p]) => tableRow(k, p)),
                '',
            );
    }
}
await mkdir(path.join(repoRoot, 'docs'), { recursive: true });
await writeFile(path.join(repoRoot, 'docs', 'catalogue.md'), catalogueLines.join('\n'));
console.log(`Generated ${Object.keys(files).length} schemas in schema/ and docs/catalogue.md.`);
