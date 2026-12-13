export function migrationFiles(files: string[], args: string[]): string[] {
  if (!args.length) return files;
  const last = files.indexOf(args[1]);
  if (args.length !== 2 || args[0] !== "--baseline" || last < 0) {
    throw new Error("Usage : db:migrate sans argument ou --baseline <dernier fichier SQL déjà appliqué>");
  }
  return files.slice(0, last + 1);
}
