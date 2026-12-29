import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import ts from "typescript";
import { PACKAGE_ROOT, REPO_ROOT } from "../scripts/config.ts";
import { loadRoutes, typePrefix } from "../scripts/routes.ts";

const DOCS_ROOT = join(REPO_ROOT, "apps/docs/src");
const CONTENT_ROOT = join(DOCS_ROOT, "content/docs");
const EXAMPLE_FILES = ["bodies", "messages", "spaces"];

const bodyTypes = new Map(
  loadRoutes()
    .filter(({ bodies }) => bodies.length === 1)
    .map((route) => [route.bodies[0], `${typePrefix(route)}JSONBody`]),
);

const findExample = (page: string, body: string) => {
  const [name, member = name] = body.split(".");
  for (const [, names, file] of page.matchAll(
    /import ([^;]+?) from "[./]+\/examples\/(\w+)";/g,
  ))
    if (new RegExp(`\\b${name}\\b`).test(names)) return `${file}.${member}`;
  throw new Error(`No example called ${body}`);
};

const examples = new Map<string, string>();
for (const file of readdirSync(CONTENT_ROOT, {
  recursive: true,
  encoding: "utf8",
}).filter((name) => name.endsWith(".mdx"))) {
  const page = readFileSync(join(CONTENT_ROOT, file), "utf8");
  for (const [, body, schema] of page.matchAll(
    /<Example\s[^>]*?body=\{([\w.]+)\}\s+schema=\{(\w+)\}/g,
  )) {
    const type = bodyTypes.get(schema);
    if (type) examples.set(findExample(page, body), type);
  }
}

const compile = (source: string) => {
  const file = join(PACKAGE_ROOT, "tests/virtual.ts");
  const options: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    allowImportingTsExtensions: true,
    skipLibCheck: true,
    strict: true,
    noEmit: true,
    types: [],
  };
  const host = ts.createCompilerHost(options);
  const { fileExists, readFile, getSourceFile } = host;
  host.fileExists = (name) => name === file || fileExists(name);
  host.readFile = (name) => (name === file ? source : readFile(name));
  host.getSourceFile = (name, ...rest) =>
    name === file
      ? ts.createSourceFile(name, source, ts.ScriptTarget.ES2022, true)
      : getSourceFile(name, ...rest);
  const program = ts.createProgram([file], options, host);
  return ts
    .getPreEmitDiagnostics(program)
    .map(({ messageText }) =>
      ts.flattenDiagnosticMessageText(messageText, "\n"),
    );
};

describe("the types match the examples in the docs", () => {
  test("the docs have examples for the routes", () => {
    assert.ok(examples.size >= 15, `Only found ${examples.size}`);
  });

  for (const file of EXAMPLE_FILES)
    test(`${file}.ts`, () => {
      const used = new Set<string>();
      const source = readFileSync(
        join(DOCS_ROOT, `examples/${file}.ts`),
        "utf8",
      )
        .replaceAll('"@mutualzz/types"', '"../src/index.ts"')
        .replace(/export const (\w+) =/g, (text, name: string) => {
          const type = examples.get(`${file}.${name}`);
          if (!type) return text;
          used.add(type);
          return `export const ${name}: ${type} =`;
        });
      assert.ok(used.size > 0, "No example is used on a page");
      const errors = compile(
        `import type { ${[...used].join(", ")} } from "../src/index.ts";\n${source}`,
      );
      assert.deepEqual(errors, []);
    });

  test("a wrong body is refused", () => {
    const errors = compile(
      `import type { RESTPostAPIChannelMessagesJSONBody } from "../src/index.ts";
      export const wrong: RESTPostAPIChannelMessagesJSONBody = { content: 5 };`,
    );
    assert.equal(errors.length, 1);
  });

  test("checking the event name tells you what is in it", () => {
    const errors = compile(
      `import { type GatewayReceivePayload, GatewayDispatchEvents, GatewayOpcodes, InteractionType } from "../src/index.ts";
      export const read = (payload: GatewayReceivePayload): string | undefined => {
        if (payload.op !== GatewayOpcodes.Dispatch) return;
        if (payload.t === GatewayDispatchEvents.MessageCreate) return payload.d.authorId;
        if (payload.t === "INTERACTION_CREATE" && payload.d.type === InteractionType.Command)
          return payload.d.command.name;
      };`,
    );
    assert.deepEqual(errors, []);
  });
});
