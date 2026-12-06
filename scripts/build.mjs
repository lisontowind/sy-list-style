import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { zipSync } from "fflate";

const root = new URL("../", import.meta.url);
const manifest = JSON.parse(await readFile(new URL("plugin.json", root), "utf8"));
const dist = fileURLToPath(new URL("dist/", root));
const output = join(dist, manifest.name);
await mkdir(output, { recursive: true });
await build({
    entryPoints: [fileURLToPath(new URL("src/index.js", root))],
    outfile: join(output, "index.js"),
    bundle: true,
    format: "cjs",
    platform: "browser",
    target: "chrome120",
    external: ["siyuan"],
    legalComments: "inline",
    footer: { js: "module.exports = module.exports.default;" },
});

const files = ["plugin.json", "index.css", manifest.icon, manifest.preview, "README.md", "LICENSE", "i18n/en_US.json", "i18n/zh_CN.json"];
await mkdir(join(output, "i18n"), { recursive: true });
for (const file of files) await cp(new URL(file, root), join(output, file));
await cp(new URL("node_modules/fflate/LICENSE", root), join(output, "fflate-LICENSE.txt"));
files.push("fflate-LICENSE.txt");

const entries = {};
for (const file of ["index.js", ...files]) entries[file] = await readFile(join(output, file));
const archive = join(dist, `${manifest.name}-${manifest.version}.zip`);
const packageZip = zipSync(entries, { level: 9 });
await Promise.all([writeFile(archive, packageZip), writeFile(join(dist, "package.zip"), packageZip)]);
console.log(`${basename(output)}, ${basename(archive)}, and package.zip built in dist/`);
