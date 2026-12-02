import { currentSpace, openFile, report, resolveFile } from "./editor.js";

export function candidates(link, machine) {
  if (link.path) return [{ path: link.path, line: link.line, column: link.column }];
  if (link.raw.startsWith("file:")) {
    const uri = /^file:(?:\/\/([^/]*))?(\/[^?#]*)/.exec(link.raw);
    if (!uri || (uri[1] && uri[1] !== "localhost" && uri[1] !== machine)) return [];
    try { return [{ path: decodeURIComponent(uri[2]) }]; }
    catch { return []; }
  }
  const out = [{ path: link.raw }];
  if (link.line) {
    const suffix = /^(.*?)(?::\d+(?::\d+|-\d+)?|#L\d+(?:-L?\d+)?)$/.exec(link.raw);
    if (suffix) out.push({ path: suffix[1], line: link.line, column: link.column });
  }
  return out;
}

export async function handleLink({ link, source }) {
  const space = currentSpace(source.space);
  if (link.kind !== "file" || !space || space.machine !== source.machine) return "pass";
  try {
    for (const pick of candidates(link, space.machine)) {
      const file = await resolveFile(space, pick.path, source.cwd);
      if (!file) continue;
      await openFile(space, file, { ...pick, cwd: source.cwd });
      return "handled";
    }
  } catch (error) {
    report(error);
    return "handled";
  }
  return "pass";
}
