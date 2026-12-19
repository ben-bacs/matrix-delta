const object = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
export function snapshot(text) {
  if (text.length > 131072) throw Error("Context exceeds 131072 characters");
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw Error("Invalid context JSON");
  }
  if (!object(data)) throw Error("Context must be a JSON object");
  return data;
}
const pathPattern = /^(?:needs|inputs|vars|github)(?:\.[a-zA-Z_][\w-]*)+$/;
function lookup(expression, context) {
  const call = /^fromJSON\(\s*([^()]+?)\s*\)$/i.exec(expression);
  const path = call ? call[1] : expression;
  if (!pathPattern.test(path))
    throw Error(
      "Resolve expressions first. Use a context path or fromJSON(path).",
    );
  let value = context;
  for (const key of path.split(".")) {
    if (!object(value) || !Object.hasOwn(value, key))
      throw Error("Resolve expressions first. Missing context value: " + path);
    value = value[key];
  }
  if (!call) return value;
  if (typeof value !== "string") throw Error("Expected JSON string at " + path);
  try {
    return JSON.parse(value);
  } catch {
    throw Error("Invalid JSON at " + path);
  }
}
export function resolve(data, context) {
  let budget = 131072;
  function visit(value) {
    if (Array.isArray(value)) return value.map(visit);
    if (object(value))
      return Object.fromEntries(
        Object.entries(value).map(([key, item]) => {
          if (key.includes("${{")) throw Error("Dynamic keys are unsupported");
          return [key, visit(item)];
        }),
      );
    if (typeof value !== "string" || !value.includes("${{")) return value;
    const match = /^\s*\$\{\{\s*([^{}]+?)\s*\}\}\s*$/.exec(value);
    if (!match) throw Error("Only whole-value expressions are supported");
    const result = lookup(match[1], context);
    budget -= JSON.stringify(result).length;
    if (budget < 0) throw Error("Expression output too large");
    return result;
  }
  const result = visit(data);
  if (JSON.stringify(result)?.length > 131072)
    throw Error("Resolved matrix exceeds 131072 characters");
  return result;
}
