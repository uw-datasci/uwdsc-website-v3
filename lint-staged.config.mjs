// Runs on `git commit` (via .husky/pre-commit) against the staged files only.
// 1. Prettier formats every staged file from the repo root, so the root .prettierignore applies.
// 2. ESLint --fix runs on staged .ts/.tsx files from the package that owns them. Each workspace
//    has its own flat config (eslint.config.*), which ESLint only finds from that package's dir.
// Commands from a function config run one after another, so the two never edit a file at once.
import { existsSync } from "node:fs";
import { dirname, join, relative } from "node:path";

const root = process.cwd();
const ESLINT_CONFIGS = ["eslint.config.js", "eslint.config.mjs", "eslint.config.cjs"];

/** The nearest directory above `file` (inside the repo) that has an ESLint flat config. */
function eslintRoot(file) {
  for (let dir = dirname(file); dir.startsWith(root) && dir !== root; dir = dirname(dir)) {
    if (ESLINT_CONFIGS.some((name) => existsSync(join(dir, name)))) return dir;
  }
  return undefined;
}

const quote = (files) => files.map((file) => `"${file}"`).join(" ");

export default (files) => {
  const commands = [`prettier --write --ignore-unknown ${quote(files)}`];

  const byPackage = new Map();
  for (const file of files.filter((f) => /\.(ts|tsx)$/.test(f))) {
    const dir = eslintRoot(file);
    if (dir) byPackage.set(dir, [...(byPackage.get(dir) ?? []), file]);
  }
  for (const [dir, pkgFiles] of byPackage) {
    commands.push(
      `pnpm --dir "${relative(root, dir)}" exec eslint --fix --no-warn-ignored ${quote(pkgFiles)}`
    );
  }

  return commands;
};
