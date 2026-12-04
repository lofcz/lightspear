# Lightspear

Interactive graphing & dynamic geometry workbench with a React + `@lofcz/mathlive` UI and a typed `AgenticBridge` (`execute`, `executeBatch`, `subscribe`, atomic XML rollback, and canvas screenshots).

## Setup & Commands

```bash
bun install
bun run engine:build   # Builds the stripped WebSimple math kernel -> public/engine/webSimple
bun run dev            # Runs Rsbuild dev server
bun run build:embed    # Builds ESM embed bundle + TypeScript declarations -> dist/
bun run typecheck      # Runs TypeScript typecheck
bun run verify:e2e     # Runs Playwright E2E verification
```

## License

EUPL-1.2. See [LICENSE](./LICENSE) and [NOTICE](./NOTICE).
