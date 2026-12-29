import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { REPO_ROOT, RESPONSES } from "./config.ts";
import { lowerFirst, upperFirst } from "./text.ts";

const SERVER_ROOT = join(REPO_ROOT, "apps/server");
const ROUTES_ROOT = join(SERVER_ROOT, "src/rest/routes");
const TYPES_ROOT = join(REPO_ROOT, "packages/types/");

interface ServerRoute {
  path: string;
  handler: ts.Node;
  middlewares: ts.Node[];
}

export interface Route {
  key: string;
  method: string;
  path: string;
  name: string;
  bodies: string[];
  queries: string[];
  response: string;
  responseTypes: string[];
  upload: string | null;
}

export const readList = (file: string, listName: string) => {
  const source = ts.createSourceFile(
    file,
    readFileSync(join(SERVER_ROOT, file), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  let list: ts.ArrayLiteralExpression | undefined;
  const findArray = (node: ts.Node) => {
    if (list) return;
    if (ts.isArrayLiteralExpression(node)) list = node;
    else ts.forEachChild(node, findArray);
  };
  for (const statement of source.statements)
    if (ts.isVariableStatement(statement))
      for (const declaration of statement.declarationList.declarations)
        if (declaration.name.getText() === listName) findArray(declaration);
  if (!list) throw new Error(`${file} has no list called ${listName}`);

  return list.elements.map((element) =>
    ts.isStringLiteral(element)
      ? element.text
      : (element as ts.PropertyAccessExpression).name.text,
  );
};

const toKey = (method: string, path: string) =>
  `${method} ${path.replace(/:\w+/g, (name) => (name === ":token" ? name : ":id"))}`;

const singular = (word: string) =>
  word.endsWith("ies") ? `${word.slice(0, -3)}y` : word.replace(/s$/, "");

const nameRoute = (path: string) => {
  const parts = path.split("/").filter(Boolean);
  let isOwn = false;
  const words = parts.flatMap((part, index) => {
    if (part.startsWith(":")) return [];
    if (part === "@me") return index === 0 ? ["CurrentUser"] : [];
    const next = parts[index + 1];
    const word = part.split("-").map(upperFirst).join("");
    if (next === "@me") isOwn = true;
    return [next?.startsWith(":") || next === "@me" ? singular(word) : word];
  });
  if (isOwn) words.splice(-1, 0, "Own");
  return words.join("");
};

const readServerRoutes = (program: ts.Program, files: string[]) => {
  const routes = new Map<string, ServerRoute>();

  for (const file of files) {
    const folder = relative(ROUTES_ROOT, file)
      .replace(/\.routes\.ts$/, "")
      .replace(/(^|\/)index$/, "");
    const visit = (node: ts.Node) => {
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        /router$/i.test(node.expression.expression.getText()) &&
        node.arguments[0] &&
        ts.isStringLiteralLike(node.arguments[0])
      ) {
        const path = `/${folder}${node.arguments[0].text}`.replace(
          /(?<=.)\/$/,
          "",
        );
        const key = toKey(node.expression.name.text.toUpperCase(), path);
        if (!routes.has(key))
          routes.set(key, {
            path,
            handler: node.arguments.at(-1)!,
            middlewares: node.arguments.slice(1, -1),
          });
      }
      ts.forEachChild(node, visit);
    };
    visit(program.getSourceFile(file)!);
  }

  return routes;
};

const readUpload = (middlewares: ts.Node[]) => {
  for (const middleware of middlewares) {
    const [, kind, field, limit] =
      /\.(single|array)\("(\w+)"(?:, (\d+))?\)/.exec(middleware.getText()) ??
      [];
    if (kind)
      return `Send it as a form (\`multipart/form-data\`) to add ${kind === "single" ? "a file" : `up to ${limit} files`} in \`${field}\`.`;
  }
  return null;
};

export const typePrefix = ({ method, name }: Pick<Route, "method" | "name">) =>
  `REST${method.charAt(0)}${method.slice(1).toLowerCase()}API${name}`;

export const loadRoutes = (): Route[] => {
  const { fileNames, options } = ts.parseJsonConfigFileContent(
    ts.readConfigFile(join(SERVER_ROOT, "tsconfig.json"), (file) =>
      ts.sys.readFile(file),
    ).config,
    ts.sys,
    SERVER_ROOT,
  );
  const files = fileNames.filter((file) => file.endsWith(".routes.ts"));
  const program = ts.createProgram(
    [...files, ...fileNames.filter((file) => file.endsWith(".d.ts"))],
    options,
  );
  const checker = program.getTypeChecker();
  const serverRoutes = readServerRoutes(program, files);

  const describeType = (
    key: string,
    type: ts.Type,
    found: Set<string>,
  ): string => {
    const symbol = type.aliasSymbol ?? type.getSymbol();
    const isShared = symbol?.declarations?.some((declaration) =>
      declaration.getSourceFile().fileName.startsWith(TYPES_ROOT),
    );
    if (isShared && symbol && !symbol.name.startsWith("__")) {
      found.add(symbol.name);
      return symbol.name;
    }
    if (type.isUnion()) {
      const options = type.types.filter(
        (option) => !(option.flags & ts.TypeFlags.Null),
      );
      const isBoolean = options.every(
        (option) => option.flags & ts.TypeFlags.BooleanLiteral,
      );
      return isBoolean && options.length === 2
        ? "boolean"
        : options.map((option) => describeType(key, option, found)).join(" | ");
    }
    if (
      type.flags & ts.TypeFlags.BigInt ||
      type.flags & ts.TypeFlags.StringLike ||
      symbol?.name === "Date"
    )
      return "string";
    if (type.flags & ts.TypeFlags.NumberLike) return "number";
    if (type.flags & ts.TypeFlags.BooleanLike) return "boolean";
    if (checker.isArrayType(type)) {
      const [element] = checker.getTypeArguments(type as ts.TypeReference);
      return `(${describeType(key, element, found)})[]`;
    }
    const properties = checker.getPropertiesOfType(type);
    if (type.flags & ts.TypeFlags.Object && properties.length <= 4)
      return `{ ${properties
        .map(
          (property) =>
            `${property.name}: ${describeType(key, checker.getTypeOfSymbol(property), found)}`,
        )
        .join("; ")} }`;

    throw new Error(
      `${key}: can't name the response (${checker.typeToString(type).slice(0, 80)}). Add it to RESPONSES in scripts/config.ts`,
    );
  };

  const readHandler = (key: string, handler: ts.Node) => {
    const name = ts.isPropertyAccessExpression(handler)
      ? handler.name
      : handler;
    const declaration = checker.getSymbolAtLocation(name)?.valueDeclaration;
    if (!declaration) throw new Error(`${key}: can't find its handler`);

    const bodies: string[] = [];
    const queries: string[] = [];
    const responses = new Set<string>();
    const responseTypes = new Set<string>();

    const visit = (node: ts.Node) => {
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression)
      ) {
        const { name: called, expression } = node.expression;
        const [input] = node.arguments;
        const [, source] =
          /^req\.(body|query)( \?\? \{\})?$/.exec(input?.getText() ?? "") ?? [];
        if (called.text === "parse" && source)
          (source === "body" ? bodies : queries).push(expression.getText());
        if (called.text === "json" && input && !RESPONSES[key])
          responses.add(
            describeType(key, checker.getTypeAtLocation(input), responseTypes),
          );
      }
      ts.forEachChild(node, visit);
    };
    visit(declaration);

    if (RESPONSES[key]) {
      for (const [found] of RESPONSES[key].matchAll(/\bAPI\w+/g))
        responseTypes.add(found);
      responses.add(RESPONSES[key]);
    }

    return {
      bodies,
      queries,
      response: [...responses].join(" | ") || "undefined",
      responseTypes: [...responseTypes],
    };
  };

  const keys = readList(
    "src/rest/middlewares/botAccess.middleware.ts",
    "BOT_ROUTES",
  );
  const unknown = Object.keys(RESPONSES).filter((key) => !keys.includes(key));
  if (unknown.length > 0)
    throw new Error(`RESPONSES has unknown routes: ${unknown.join(", ")}`);

  return keys.map((key) => {
    const route = serverRoutes.get(key);
    if (!route) throw new Error(`The server has no route ${key}`);
    return {
      key,
      method: key.split(" ")[0],
      path: route.path,
      name: nameRoute(route.path),
      upload: readUpload(route.middlewares),
      ...readHandler(key, route.handler),
    };
  });
};

export const printRouteHelpers = (routes: Route[]) => {
  const paths = new Map<string, string>();
  for (const { name, path } of routes) {
    const known = paths.get(name);
    if (known === undefined) paths.set(name, path);
    else if (toKey("", known) !== toKey("", path))
      throw new Error(`Two different paths are called ${name}`);
  }

  const helpers = [...paths].map(([name, path]) => {
    const parameters = [...path.matchAll(/:(\w+)/g)].map(
      ([, parameter]) => `${parameter}: string`,
    );
    const template = path.replace(/:(\w+)/g, "${$1}");
    return `/** \`${path.replace(/:(\w+)/g, "{$1}")}\` */\n${lowerFirst(name)}: (${parameters.join(", ")}) => \`${template}\` as const,`;
  });
  return `export const Routes = {\n${helpers.join("\n")}\n};`;
};
