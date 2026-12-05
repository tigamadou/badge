/* eslint-disable @typescript-eslint/no-require-imports -- script CommonJS lance par node */
// Faux mysqldump des tests. Pilote par l'environnement :
// FAKE_DUMP_MODE = ok | fail | hang ; FAKE_DUMP_REPORT = fichier ou ecrire les arguments et l'etat du fichier d'identifiants.
const fs = require("node:fs");
const args = process.argv.slice(2);
const defaults = args.find((a) => a.startsWith("--defaults-extra-file="));
const file = defaults ? defaults.split("=")[1] : null;
if (process.env.FAKE_DUMP_REPORT) {
  const report = {
    args,
    fileMode: file ? (fs.statSync(file).mode & 0o777).toString(8) : null,
    fileContent: file ? fs.readFileSync(file, "utf8") : null,
  };
  fs.writeFileSync(process.env.FAKE_DUMP_REPORT, JSON.stringify(report));
}
const mode = process.env.FAKE_DUMP_MODE || "ok";
if (mode === "fail") {
  process.stderr.write(`Access denied for password ${process.env.FAKE_DUMP_LEAK || ""}\n`);
  process.exit(2);
} else if (mode === "hang") {
  setInterval(() => {}, 1000);
} else {
  process.stdout.write("-- faux dump\nCREATE TABLE t (id int);\n");
}
