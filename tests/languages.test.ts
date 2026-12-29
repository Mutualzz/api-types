import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { readApi } from "../scripts/api.ts";
import { PACKAGE_ROOT } from "../scripts/config.ts";
import * as gateway from "../src/generated/gateway.ts";
import * as payloads from "../src/generated/payloads.ts";
import * as permissions from "../src/generated/permissions.ts";
import * as rest from "../src/generated/rest.ts";

const exported: Record<string, unknown> = {
  ...gateway,
  ...payloads,
  ...permissions,
  ...rest,
};
const api = readApi(
  ["payloads", "permissions", "rest", "gateway"].map((name) =>
    readFileSync(join(PACKAGE_ROOT, `src/generated/${name}.ts`), "utf8"),
  ),
);

describe("what the other languages get", () => {
  test("every exported value is there", () => {
    const names = [
      ...api.texts,
      ...api.limits,
      ...api.lists,
      ...api.enums,
      ...api.flags,
      ...api.textGroups,
    ].map(({ name }) => name);
    assert.deepEqual([...names, "Routes"].sort(), Object.keys(exported).sort());
  });

  test("the values are the same as in TypeScript", () => {
    for (const { name, value } of [...api.texts, ...api.limits, ...api.lists])
      assert.deepEqual(value, exported[name], name);

    for (const { name, entries } of [...api.enums, ...api.textGroups]) {
      const members = exported[name] as Record<string, unknown>;
      for (const entry of entries)
        assert.equal(entry.value, members[entry.name], `${name}.${entry.name}`);
    }

    for (const { name, entries } of api.flags) {
      const members = exported[name] as Record<string, bigint>;
      assert.equal(entries.length, Object.keys(members).length);
      for (const entry of entries)
        assert.equal(1n << BigInt(entry.value), members[entry.name]);
    }
  });

  test("the routes are the same as in TypeScript", () => {
    const routes = rest.Routes as Record<string, (...ids: string[]) => string>;
    assert.equal(api.routes.length, Object.keys(routes).length);
    for (const { name, parameters, parts } of api.routes) {
      const path = parts
        .map(({ text, parameter = "" }) => parameter + text)
        .join("");
      assert.equal(path, routes[name](...parameters));
    }
  });
});
