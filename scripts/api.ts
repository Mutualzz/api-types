import ts from "typescript";

export interface Entry<Value> {
  name: string;
  value: Value;
  comments: string[];
}

export interface Group<Value> {
  name: string;
  entries: Entry<Value>[];
}

export interface RouteHelper {
  name: string;
  parameters: string[];
  parts: { text: string; parameter?: string }[];
  comments: string[];
}

export interface Api {
  texts: Entry<string>[];
  limits: Entry<number>[];
  lists: Entry<string[]>[];
  enums: Group<number>[];
  flags: Group<number>[];
  textGroups: Group<string>[];
  routes: RouteHelper[];
}

const readComments = (node: ts.Node) =>
  ts
    .getJSDocCommentsAndTags(node)
    .filter(ts.isJSDoc)
    .flatMap((doc) =>
      (ts.getTextOfJSDocComment(doc.comment) ?? "").split(/\n\s*\n/),
    )
    .map((line) => line.trim())
    .filter(Boolean);

const unwrap = (node: ts.Expression): ts.Expression =>
  ts.isAsExpression(node) ? unwrap(node.expression) : node;

const readNumber = (node: ts.Expression): number | undefined => {
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (
    !ts.isBinaryExpression(node) ||
    node.operatorToken.kind !== ts.SyntaxKind.AsteriskToken
  )
    return undefined;
  const left = readNumber(node.left);
  const right = readNumber(node.right);
  return left === undefined || right === undefined ? undefined : left * right;
};

const readShift = (node: ts.Expression) => {
  if (!ts.isBinaryExpression(node) || !ts.isBigIntLiteral(node.right))
    return undefined;
  return node.operatorToken.kind === ts.SyntaxKind.LessThanLessThanToken &&
    node.left.getText() === "1n"
    ? Number(node.right.text.slice(0, -1))
    : undefined;
};

const readRoute = (property: ts.PropertyAssignment): RouteHelper => {
  if (!ts.isArrowFunction(property.initializer))
    throw new Error(`${property.name.getText()} isn't a function`);
  const { parameters, body } = property.initializer;
  const template = unwrap(body as ts.Expression);
  const parts: RouteHelper["parts"] = [];

  if (ts.isNoSubstitutionTemplateLiteral(template))
    parts.push({ text: template.text });
  else if (ts.isTemplateExpression(template)) {
    parts.push({ text: template.head.text });
    for (const { expression, literal } of template.templateSpans)
      parts.push({ text: literal.text, parameter: expression.getText() });
  } else throw new Error(`Can't read the route ${property.name.getText()}`);

  return {
    name: property.name.getText(),
    parameters: parameters.map(({ name }) => name.getText()),
    parts,
    comments: readComments(property),
  };
};

export const readApi = (sources: string[]): Api => {
  const api: Api = {
    texts: [],
    limits: [],
    lists: [],
    enums: [],
    flags: [],
    textGroups: [],
    routes: [],
  };

  const readObject = (name: string, object: ts.ObjectLiteralExpression) => {
    const properties = object.properties.filter(ts.isPropertyAssignment);
    if (name === "Routes") {
      api.routes = properties.map(readRoute);
      return;
    }

    const readGroup = <Value>(
      read: (node: ts.Expression) => Value | undefined,
    ): Group<Value> | undefined => {
      const entries: Entry<Value>[] = [];
      for (const property of properties) {
        const value = read(property.initializer);
        if (value === undefined) return undefined;
        entries.push({
          name: property.name.getText(),
          value,
          comments: readComments(property),
        });
      }
      return { name, entries };
    };

    const numbers = readGroup(readNumber);
    const shifts = readGroup(readShift);
    const texts = readGroup((node) =>
      ts.isStringLiteral(node) ? node.text : undefined,
    );
    if (numbers) api.enums.push(numbers);
    else if (shifts) api.flags.push(shifts);
    else if (texts) api.textGroups.push(texts);
    else throw new Error(`Can't write ${name} in other languages`);
  };

  const readVariable = (
    name: string,
    initializer: ts.Expression,
    comments: string[],
  ) => {
    const node = unwrap(initializer);
    const number = readNumber(node);
    if (number !== undefined)
      api.limits.push({ name, value: number, comments });
    else if (ts.isStringLiteral(node))
      api.texts.push({ name, value: node.text, comments });
    else if (ts.isArrayLiteralExpression(node))
      api.lists.push({
        name,
        value: node.elements.map((element) => {
          if (ts.isStringLiteral(element)) return element.text;
          throw new Error(`Can't write ${name} in other languages`);
        }),
        comments,
      });
    else if (ts.isObjectLiteralExpression(node)) readObject(name, node);
    else throw new Error(`Can't write ${name} in other languages`);
  };

  for (const source of sources) {
    const file = ts.createSourceFile(
      "source.ts",
      source,
      ts.ScriptTarget.Latest,
      true,
    );
    for (const statement of file.statements) {
      if (ts.isVariableStatement(statement))
        for (const { name, initializer } of statement.declarationList
          .declarations)
          readVariable(name.getText(), initializer!, readComments(statement));

      if (ts.isEnumDeclaration(statement))
        api.enums.push({
          name: statement.name.text,
          entries: statement.members.map((member) => ({
            name: member.name.getText(),
            value: readNumber(member.initializer!)!,
            comments: readComments(member),
          })),
        });
    }
  }
  return api;
};
