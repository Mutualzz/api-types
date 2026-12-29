import { join } from "node:path";
import ts from "typescript";
import { HIDDEN_FIELDS, REPLACED_TYPES, REPO_ROOT } from "./config.ts";

const SOURCE_ROOT = join(REPO_ROOT, "packages/types/src");

const isTopLevel = (declaration: ts.Declaration) => {
  const owner = ts.isVariableDeclaration(declaration)
    ? declaration.parent.parent
    : declaration;
  return ts.isSourceFile(owner.parent);
};

export const createPayloadPrinter = () => {
  const program = ts.createProgram([join(SOURCE_ROOT, "index.ts")], {
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    strict: true,
    noEmit: true,
  });
  const checker = program.getTypeChecker();
  const entry = program.getSourceFile(join(SOURCE_ROOT, "index.ts"))!;
  const exported = new Map(
    checker
      .getExportsOfModule(checker.getSymbolAtLocation(entry)!)
      .map((symbol) => [symbol.name, symbol]),
  );
  const printer = ts.createPrinter({ removeComments: true });
  const printed = new Map<string, { symbol: ts.Symbol; text: string }>();
  const waiting: ts.Symbol[] = [];

  const resolveSymbol = (symbol: ts.Symbol) =>
    symbol.flags & ts.SymbolFlags.Alias
      ? checker.getAliasedSymbol(symbol)
      : symbol;

  const add = (name: string) => {
    const symbol = exported.get(REPLACED_TYPES[name] ?? name);
    if (!symbol) throw new Error(`@mutualzz/types doesn't export ${name}`);
    waiting.push(resolveSymbol(symbol));
  };

  const toWireType: ts.TransformerFactory<ts.Node> = (context) => {
    const text = () =>
      ts.factory.createKeywordTypeNode(ts.SyntaxKind.StringKeyword);
    const visit = (node: ts.Node): ts.Node => {
      if (node.kind === ts.SyntaxKind.BigIntKeyword) return text();
      if (ts.isTypeReferenceNode(node) && ts.isIdentifier(node.typeName)) {
        const { text: name } = node.typeName;
        if (name === "Date") return text();
        if (REPLACED_TYPES[name]) {
          add(REPLACED_TYPES[name]);
          return ts.factory.createTypeReferenceNode(REPLACED_TYPES[name]);
        }
      }
      if (ts.isIdentifier(node) && node.parent) {
        const symbol = checker.getSymbolAtLocation(node);
        const target = symbol && resolveSymbol(symbol);
        if (
          target?.declarations?.some(
            (declaration) =>
              isTopLevel(declaration) &&
              declaration.getSourceFile().fileName.startsWith(SOURCE_ROOT),
          )
        )
          waiting.push(target);
      }
      return ts.visitEachChild(node, visit, context);
    };
    return (node) => ts.visitNode(node, visit);
  };

  const print = (node: ts.Node) => {
    const { transformed, dispose } = ts.transform(node, [toWireType]);
    const text = printer.printNode(
      ts.EmitHint.Unspecified,
      transformed[0],
      node.getSourceFile(),
    );
    dispose();
    return text;
  };

  const printFlattened = (declaration: ts.TypeAliasDeclaration) => {
    const name = declaration.name.text;
    const hidden = HIDDEN_FIELDS[name] ?? [];
    const type = checker.getTypeAtLocation(declaration);
    const fields = checker
      .getPropertiesOfType(type)
      .filter((property) => !hidden.includes(property.name))
      .map((property) => {
        const signature = property.declarations![0] as ts.PropertySignature;
        const mark = property.flags & ts.SymbolFlags.Optional ? "?" : "";
        return `${property.name}${mark}: ${print(signature.type!)};`;
      });
    return `export interface ${name} {\n${fields.join("\n")}\n}`;
  };

  const printDeclaration = (declaration: ts.Declaration) => {
    if (ts.isVariableDeclaration(declaration))
      return print(declaration.parent.parent);
    if (
      ts.isTypeAliasDeclaration(declaration) &&
      /\bOmit</.test(declaration.type.getText())
    )
      return printFlattened(declaration);
    return print(declaration);
  };

  const printAll = () => {
    while (waiting.length > 0) {
      const symbol = waiting.pop()!;
      const existing = printed.get(symbol.name);
      if (existing) {
        if (existing.symbol !== symbol)
          throw new Error(`Two different types are called ${symbol.name}`);
        continue;
      }
      const entry = { symbol, text: "" };
      printed.set(symbol.name, entry);
      entry.text = symbol.declarations!.map(printDeclaration).join("\n\n");
    }
    return [...printed]
      .sort(([first], [second]) => (first < second ? -1 : 1))
      .map(([, { text }]) => text)
      .join("\n\n");
  };

  return {
    add,
    printAll,
    names: () => [...exported.keys()],
  };
};
