import * as sharedTypes from "@mutualzz/types";
import * as validators from "@mutualzz/validators";
import { z } from "zod";
import { DOCUMENTED_FIELDS_ONLY } from "./config.ts";
import { type Docs, shapeOf } from "./docs.ts";
import { toComment, upperFirst } from "./text.ts";

type EnumObject = Record<string, string | number>;
type Definition = z.core.$ZodTypeDef & Record<string, any>;

const SCHEMA_GROUPS = {
  Command: validators.applicationCommandSchemas,
  Message: validators.messageComponentSchemas,
  Modal: validators.modalFieldSchemas,
};

const enumNames = new Map<unknown, string>(
  Object.entries(sharedTypes)
    .filter(
      ([name, value]) =>
        /^[A-Z][a-z]/.test(name) &&
        typeof value === "object" &&
        value !== null &&
        Object.entries(value).some(
          ([key, entry]) =>
            /^\d+$/.test(key) &&
            (value as Record<string, unknown>)[String(entry)] === Number(key),
        ),
    )
    .map(([name, value]) => [value, name]),
);

const localeList = sharedTypes.COMMAND_LOCALES.join();

const readTypeEnum = (group: string, key: string): EnumObject => {
  if (group !== "Command") return sharedTypes.ComponentType;
  return key === "command" || key === "contextCommand"
    ? sharedTypes.ApplicationCommandType
    : sharedTypes.ApplicationCommandOptionType;
};

const definitionOf = (schema: z.core.$ZodType) => schema._zod.def as Definition;

const isPlainText = (schema: z.core.$ZodType): boolean => {
  const definition = definitionOf(schema);
  return (
    definition.type === "string" ||
    (definition.type === "pipe" && isPlainText(definition.in))
  );
};

const isParsedText = (schema: z.core.$ZodType) => {
  const definition = definitionOf(schema);
  return (
    definition.type === "pipe" &&
    isPlainText(definition.in) &&
    definitionOf(definition.out).type !== "transform"
  );
};

const mentions = (text = "", limit: string) =>
  text.toLowerCase().includes(limit.slice(0, -1).toLowerCase());

export const createBodyPrinter = (docs: Docs) => {
  const usedEnums = new Set<string>();
  const declarations = new Map<string, string>();
  const namesByShape = new Map<unknown, string>();

  const describeRange = (minimum?: number, maximum?: number, unit = "") => {
    const isLimit = (limit?: number) =>
      limit !== undefined && Math.abs(limit) < Number.MAX_SAFE_INTEGER;
    if (isLimit(minimum) && isLimit(maximum))
      return [
        minimum === maximum
          ? `Exactly ${minimum}${unit}.`
          : `${minimum}-${maximum}${unit}.`,
      ];
    if (isLimit(maximum)) return [`Up to ${maximum}${unit}.`];
    if (isLimit(minimum) && minimum !== 0)
      return [
        minimum === 1 && unit === " entries"
          ? "At least 1 entry."
          : `At least ${minimum}${unit}.`,
      ];
    return [];
  };

  const readLimits = (schema: z.core.$ZodType): string[] => {
    const definition = definitionOf(schema);
    if (
      ["optional", "nullable", "default", "prefault"].includes(definition.type)
    )
      return readLimits(definition.innerType);
    if (definition.type === "pipe")
      return readLimits(
        definitionOf(definition.in).type === "transform"
          ? definition.out
          : definition.in,
      );

    const checks = ((definition.checks ?? []) as z.core.$ZodCheck[]).map(
      (check) => check._zod.def as { check: string } & Record<string, number>,
    );
    const readBound = (kinds: string[], field: string) =>
      checks.find(({ check }) => kinds.includes(check))?.[field];
    const minimum =
      readBound(["min_length"], "minimum") ??
      readBound(["greater_than"], "value");
    const maximum =
      readBound(["max_length"], "maximum") ?? readBound(["less_than"], "value");
    if (definition.type === "string")
      return describeRange(minimum, maximum, " characters");
    if (definition.type === "array")
      return describeRange(minimum, maximum, " entries");
    if (definition.type === "number") return describeRange(minimum, maximum);
    return [];
  };

  const readDefault = (schema: z.core.$ZodType) => {
    const definition = definitionOf(schema);
    if (definition.type !== "default") return [];
    const { defaultValue } = definition;
    if (Array.isArray(defaultValue) && defaultValue.length === 0) return [];
    return [`@defaultValue ${JSON.stringify(defaultValue)}`];
  };

  const printValue = (value: unknown, names?: EnumObject) => {
    const enumName = names && enumNames.get(names);
    const member = names?.[String(value)];
    if (!enumName || typeof member !== "string") return JSON.stringify(value);
    usedEnums.add(enumName);
    return `${enumName}.${member}`;
  };

  const readText = (name: string, field: z.core.$ZodType) => {
    const documented = docs.textByField.get(field as z.ZodType);
    return documented?.name === name ? documented.text : undefined;
  };

  const readComponentType = (field: z.core.$ZodType) =>
    docs.componentTypes.has(field as z.ZodType)
      ? sharedTypes.ComponentType
      : undefined;

  const printFields = (
    shape: Record<string, z.core.$ZodType>,
    typeEnum?: EnumObject,
  ) => {
    const texts = docs.fieldsByShape.get(shape) ?? {};
    const fields = Object.entries(shape).map(([name, field]) => {
      const text = texts[name] ?? readText(name, field);
      const comment = toComment([
        ...(text ? [text] : []),
        ...readLimits(field).filter((limit) => !mentions(text, limit)),
        ...readDefault(field),
      ]);
      const isOptional =
        field._zod.optin === "optional" ||
        definitionOf(field).type === "default";
      const mark = isOptional ? "?" : "";
      const names =
        docs.enumByField.get(field as z.ZodType) ??
        (name === "type" ? (typeEnum ?? readComponentType(field)) : undefined);
      return `${comment}${name}${mark}: ${print(field, names)};`;
    });
    return `{\n${fields.join("\n")}\n}`;
  };

  const print = (schema: z.core.$ZodType, names?: EnumObject): string => {
    const definition = definitionOf(schema);

    switch (definition.type) {
      case "string":
        return "string";
      case "number":
      case "int":
        return "number";
      case "boolean":
        return "boolean";
      case "null":
        return "null";
      case "undefined":
      case "void":
        return "undefined";
      case "literal":
        return (definition.values as unknown[])
          .map((value) => printValue(value, names))
          .join(" | ");
      case "enum": {
        const enumName = enumNames.get(definition.entries);
        if (enumName) {
          usedEnums.add(enumName);
          return enumName;
        }
        if (Object.values(definition.entries).join() === localeList) {
          usedEnums.add("CommandLocale");
          return "CommandLocale";
        }
        return Object.entries(definition.entries as EnumObject)
          .filter(([key]) => !/^\d+$/.test(key))
          .map(([, value]) => printValue(value, names))
          .join(" | ");
      }
      case "array": {
        const element = print(definition.element, names);
        return `(${element})[]`;
      }
      case "tuple":
        return `[${(definition.items as z.core.$ZodType[]).map((item) => print(item)).join(", ")}]`;
      case "record":
        return definitionOf(definition.keyType).type === "enum"
          ? `Partial<Record<${print(definition.keyType)}, ${print(definition.valueType)}>>`
          : `Record<${print(definition.keyType)}, ${print(definition.valueType)}>`;
      case "union": {
        const options = definition.options as z.core.$ZodType[];
        const typed = options.filter((option) => !isParsedText(option));
        return [
          ...new Set(
            (typed.length > 0 ? typed : options).map((option) =>
              print(option, names),
            ),
          ),
        ].join(" | ");
      }
      case "intersection":
        return `(${print(definition.left)}) & (${print(definition.right)})`;
      case "optional":
      case "default":
      case "prefault":
      case "catch":
      case "readonly":
      case "nonoptional":
        return print(definition.innerType, names);
      case "nullable":
        return ["any", "unknown"].includes(
          definitionOf(definition.innerType).type,
        )
          ? "null"
          : `${print(definition.innerType, names)} | null`;
      case "lazy":
        return print(definition.getter(), names);
      case "pipe":
        return definitionOf(definition.in).type === "transform" ||
          isParsedText(schema)
          ? print(definition.out, names)
          : print(definition.in, names);
      case "object": {
        const name = namesByShape.get(definition.shape);
        return name ?? printFields(definition.shape);
      }
      case "any":
      case "unknown":
        return "unknown";
      default:
        throw new Error(
          `Can't write the type of a "${definition.type}" schema`,
        );
    }
  };

  const declare = (name: string, schema: z.core.$ZodType, notes: string[]) => {
    const shape = shapeOf(schema as z.ZodType);
    const isKnown = shape && namesByShape.has(shape);
    declarations.set(
      name,
      shape && !isKnown
        ? `${toComment(notes)}export interface ${name} ${printFields(shape)}`
        : `${toComment(notes)}export type ${name} = ${print(schema)};`,
    );
  };

  for (const [group, schemas] of Object.entries(SCHEMA_GROUPS))
    for (const [key, schema] of Object.entries(schemas)) {
      const name = upperFirst(key);
      namesByShape.set(
        shapeOf(schema),
        `${name.includes(group) ? name : group + name}Input`,
      );
    }
  for (const [group, schemas] of Object.entries(SCHEMA_GROUPS))
    for (const [key, schema] of Object.entries(schemas)) {
      const shape = shapeOf(schema)!;
      const name = namesByShape.get(shape)!;
      declarations.set(
        name,
        `export interface ${name} ${printFields(shape, readTypeEnum(group, key))}`,
      );
    }

  const readSchema = (validatorName: string) => {
    const schema = (validators as Record<string, unknown>)[validatorName];
    if (!schema) throw new Error(`No validator called ${validatorName}`);
    if (!DOCUMENTED_FIELDS_ONLY.includes(validatorName))
      return schema as z.core.$ZodType;

    const fields = Object.entries(shapeOf(schema as z.ZodType)!).filter(
      ([name, field]) => readText(name, field),
    );
    return z.object(Object.fromEntries(fields) as z.ZodRawShape);
  };

  return {
    usedEnums,
    declarations,
    declare: (name: string, validatorName: string, notes: string[] = []) =>
      declare(name, readSchema(validatorName), notes),
    print: (validatorName: string) => print(readSchema(validatorName)),
  };
};
