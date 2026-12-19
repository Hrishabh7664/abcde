// Read on the server at request time. Restrict both UI and handlers.
export function enabled(name: string) {
  if (!/^[A-Z][A-Z0-9_]*$/.test(name)) return false;
  return process.env["FEATURE_" + name] === "true";
}
