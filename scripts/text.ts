export const toComment = (lines: string[], indent = "") => {
  if (lines.length === 0) return "";
  const safeLines = lines.map((line) => line.replaceAll("*/", "*\\/"));
  if (safeLines.length === 1) return `${indent}/** ${safeLines[0]} */\n`;
  return `${indent}/**\n${safeLines.map((line) => `${indent} * ${line}`).join(`\n${indent} *\n`)}\n${indent} */\n`;
};

export const upperFirst = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

export const lowerFirst = (text: string) =>
  text.charAt(0).toLowerCase() + text.slice(1);
