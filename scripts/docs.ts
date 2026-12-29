import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import type { z } from "zod";
import { DOCS_URL, PACKAGE_ROOT, REPO_ROOT } from "./config.ts";

type EnumObject = Record<string, string | number>;
type Texts = Record<string, string>;

interface FieldTable {
  title: string;
  schema: z.ZodType;
  about: Texts;
  names?: Record<string, EnumObject>;
}

const CONTENT_ROOT = join(REPO_ROOT, "apps/docs/src/content/docs");
const CACHE_ROOT = join(PACKAGE_ROOT, ".cache");
const SKIPPED_IMPORT = /\.astro$|\?raw$|^astro|^@astrojs|\/examples\//;

const listPages = () =>
  readdirSync(CONTENT_ROOT, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".mdx"))
    .sort();

export const shapeOf = (schema: z.ZodType) =>
  schema._zod.def.type === "object"
    ? (schema as z.ZodObject)._zod.def.shape
    : undefined;

const absoluteLinks = (text: string, page: string) =>
  text
    .replaceAll("](/", `](${DOCS_URL}/`)
    .replaceAll("](#", `](${DOCS_URL}/${page.replace(/\.mdx$/, "")}/#`);

const readScript = (source: string, file: string) =>
  source
    .replace(/^---\n[\s\S]*?\n---\n/, "")
    .split(/\n{2,}/)
    .filter((block) => /^\s*(import|export) /.test(block))
    .map((block) => {
      const parsed = ts.createSourceFile(file, block, ts.ScriptTarget.Latest);
      return parsed.statements
        .filter(
          (statement) =>
            !ts.isImportDeclaration(statement) ||
            !SKIPPED_IMPORT.test(
              (statement.moduleSpecifier as ts.StringLiteral).text,
            ),
        )
        .map((statement) => {
          const text = block.slice(statement.pos, statement.end);
          if (!ts.isImportDeclaration(statement)) return text;
          return text.replace(/"(\.[^"]+)"/, (_match, specifier: string) =>
            JSON.stringify(`${resolve(dirname(file), specifier)}.ts`),
          );
        })
        .join("\n");
    })
    .join("\n");

const readTables = (source: string) =>
  [...source.matchAll(/<FieldTable\n[\s\S]*?\n\/>/g)].map(([table]) => {
    const parsed = ts.createSourceFile(
      "table.tsx",
      `(${table})`,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const statement = parsed.statements[0] as ts.ExpressionStatement;
    const element = (statement.expression as ts.ParenthesizedExpression)
      .expression as ts.JsxSelfClosingElement;
    const fields = element.attributes.properties.map((attribute) => {
      const { name, initializer } = attribute as ts.JsxAttribute;
      const value = ts.isJsxExpression(initializer!)
        ? initializer.expression!.getText()
        : initializer!.getText();
      return `${name.getText()}: ${value}`;
    });
    return `{ ${fields.join(", ")} }`;
  });

const loadTables = async (page: string) => {
  const file = join(CONTENT_ROOT, page);
  const source = readFileSync(file, "utf8").replaceAll("\r\n", "\n");
  const tables = readTables(source);
  if (tables.length === 0) return [];

  const module = join(CACHE_ROOT, `${page.replaceAll("/", "-")}.ts`);
  writeFileSync(
    module,
    `${readScript(source, file)}\nexport const fieldTables = [${tables.join(",\n")}];\n`,
  );
  const { fieldTables } = (await import(pathToFileURL(module).href)) as {
    fieldTables: FieldTable[];
  };
  return fieldTables;
};

export const loadDocs = async () => {
  const fieldsByShape = new Map<unknown, Texts>();
  const textByField = new Map<z.ZodType, { name: string; text: string }>();
  const enumByField = new Map<z.ZodType, EnumObject>();
  const componentTypes = new Set<z.ZodType>();
  const events: Texts = {};

  rmSync(CACHE_ROOT, { recursive: true, force: true });
  mkdirSync(CACHE_ROOT);

  for (const page of listPages()) {
    for (const { title, schema, about, names } of await loadTables(page)) {
      const shape = shapeOf(schema);
      if (!shape)
        throw new Error(
          `${relative(REPO_ROOT, page)}: "${title}" has no fields`,
        );

      const texts = Object.fromEntries(
        Object.entries(about).map(([name, text]) => [
          name,
          absoluteLinks(text, page),
        ]),
      );
      fieldsByShape.set(shape, texts);

      for (const [name, field] of Object.entries(shape)) {
        const schemaField = field as z.ZodType;
        if (texts[name] && !textByField.has(schemaField))
          textByField.set(schemaField, { name, text: texts[name] });
        if (names?.[name]) enumByField.set(schemaField, names[name]);
        else if (name === "type") componentTypes.add(schemaField);
      }
    }

    if (page === "gateway.mdx")
      for (const [, event, text] of readFileSync(
        join(CONTENT_ROOT, page),
        "utf8",
      ).matchAll(/^\| `([A-Z][A-Z_]+)` +\| (.+?) +\|\r?$/gm))
        events[event] = absoluteLinks(text, page);
  }

  rmSync(CACHE_ROOT, { recursive: true, force: true });
  return { fieldsByShape, textByField, enumByField, componentTypes, events };
};

export type Docs = Awaited<ReturnType<typeof loadDocs>>;
