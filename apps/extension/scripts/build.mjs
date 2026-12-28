import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const appDir = resolve(scriptsDir, "..");
const repoRoot = resolve(appDir, "../..");
const buildDir = join(appDir, ".build");
const outputDir = join(appDir, "dist");
const tsc = join(repoRoot, "node_modules", "typescript", "bin", "tsc");

await rm(buildDir, { recursive: true, force: true });
await rm(outputDir, { recursive: true, force: true });
await mkdir(buildDir, { recursive: true });

execFileSync(
  process.execPath,
  [
    tsc,
    "--project", join(appDir, "tsconfig.json"),
    "--noEmit", "false",
    "--outDir", buildDir
  ],
  { cwd: repoRoot, stdio: "inherit" }
);

const targets = [
  {
    directory: "chrome-source",
    manifest: "chrome-source.json",
    background: "source",
    role: "source"
  },
  {
    directory: "firefox-destination",
    manifest: "firefox-destination.json",
    background: "destination",
    role: "destination"
  },
  {
    directory: "chromium-destination",
    manifest: "chromium-destination.json",
    background: "destination",
    role: "destination"
  }
];

for (const target of targets) {
  const destination = join(outputDir, target.directory);
  await mkdir(destination, { recursive: true });

  await cp(join(buildDir, "shared"), join(destination, "shared"), { recursive: true });
  await cp(
    join(buildDir, target.background),
    join(destination, target.background),
    { recursive: true }
  );
  await cp(join(appDir, "popup.css"), join(destination, "popup.css"));

  const manifestText = await readFile(
    join(appDir, "manifests", target.manifest),
    "utf8"
  );
  const manifest = JSON.parse(manifestText);
  await writeFile(
    join(destination, "manifest.json"),
    JSON.stringify(manifest, null, 2) + "\n",
    "utf8"
  );

  const popup = (await readFile(join(appDir, "popup.html"), "utf8"))
    .replace('data-role="destination"', 'data-role="' + target.role + '"');
  await writeFile(join(destination, "popup.html"), popup, "utf8");
}

console.log("Built browser extensions:");
for (const target of targets) {
  console.log("  " + join(outputDir, target.directory));
}
