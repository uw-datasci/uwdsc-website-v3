# UWDSC Website v3 - Developer Onboarding Guide

Welcome to the UW Data Science Club website repository! This guide will help you understand the codebase architecture, setup process, and development workflow.

## 🚀 Quick Setup

> 📖 For detailed setup instructions and environment configuration, visit **[docs.uwdatascience.ca/getting-started](https://docs.uwdatascience.ca/getting-started)**

### Prerequisites

- Node.js >= 24
- pnpm 11.x (run `corepack enable` once; see [Getting Started](https://docs.uwdatascience.ca/getting-started) for details)

### Quick Start

```bash
# 1. Clone the repository
git clone https://github.com/uw-datasci/uwdsc-website-v3.git
cd uwdsc-website-v3

# 2. Install dependencies
pnpm install

# 3. Set up the Infisical machine identity (or leave it blank to log in as yourself)
cp .env.example .env

# 4. Start development servers (secrets are injected at runtime, never written to disk)
pnpm dev
```

### Common Commands

```bash
pnpm dev                       # Start all apps
pnpm dev:web                   # Start main website only
pnpm dev:admin                 # Start admin app only
pnpm build                     # Build all packages
pnpm build:local               # Build web + admin with secrets injected (local)
pnpm lint                      # Lint all packages
pnpm format                    # Format the whole repo with prettier
pnpm check                     # Everything pre-push runs (format check, lint, types, builds)
pnpm ui:add <component-name>   # Add shadcn components
```

## Git hooks

`pnpm install` sets up [husky](https://typicode.github.io/husky/) hooks that mirror the CI
Quality Gate, so problems surface before a PR does:

| Hook       | Runs                                                                                                                                                                                             | Time          |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------- |
| pre-commit | `lint-staged`: prettier `--write` on staged files, then `eslint --fix` on staged `.ts`/`.tsx` from the package that owns them (re-staged automatically), then `pnpm check-types` (turbo, cached) | a few seconds |
| pre-push   | `pnpm check`: prettier `--check`, `turbo lint check-types`, then `pnpm build:local` (web and admin with secrets injected from Infisical)                                                         | ~30–60s       |

Run `pnpm check` yourself at any time, and `pnpm format` to format the whole repo. Skip a hook
once with `git commit --no-verify` or `git push --no-verify` (CI still runs the same checks).
Don't run `pnpm ci`: that's pnpm's built-in clean install, and it deletes `node_modules`.

`pnpm build:local` builds with secrets injected from Infisical; plain `pnpm build` is what CI
and Vercel run, with their own environment, so it fails locally on missing secrets.

**GitHub Desktop / VS Code Source Control.** The hooks run there too. On macOS, GUI apps don't
load your shell profile, so if Node or pnpm comes from nvm, fnm, or `PNPM_HOME`, the hook fails
with "pnpm not found on PATH". Husky sources `~/.config/husky/init.sh` before every hook, so
put your PATH setup there once:

```sh
# ~/.config/husky/init.sh — pick what matches your setup
export NVM_DIR="$HOME/.nvm"; [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
export PNPM_HOME="$HOME/Library/pnpm"; export PATH="$PNPM_HOME:$PATH"
```

**Windows.** Hooks run through Git for Windows' `sh`, which GitHub Desktop bundles too.
`.gitattributes` keeps `.husky/` files on LF line endings, because CRLF breaks `sh`.

## 📚 Documentation

For comprehensive documentation including architecture, development workflows, and best practices, visit **[docs.uwdatascience.ca](https://docs.uwdatascience.ca)**.

### Key Documentation Sections

- **[Getting Started](https://docs.uwdatascience.ca/getting-started)** - Complete environment setup and installation guide
- **[Architecture](https://docs.uwdatascience.ca/architecture)** - Monorepo structure, design system, and API architecture
- **[Guides](https://docs.uwdatascience.ca/guides)** - Step-by-step development guides for common tasks
- **[Packages](https://docs.uwdatascience.ca/packages)** - Detailed package documentation

## 🆘 Getting Help

- Check the [documentation](https://docs.uwdatascience.ca) for detailed guides and architecture information
- Review the [Getting Started guide](https://docs.uwdatascience.ca/getting-started) for setup help
- Reach out to your VPs for more questions/clarifications

Happy coding! 🚀
