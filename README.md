# React + TypeScript + Vite

## Deploying to Vercel with Supabase

In Vercel, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under **Project Settings → Environment Variables** for Production (and Preview if you use preview deployments). Use the URL and anon/publishable key for the same Supabase project used locally. These `VITE_` values are embedded into the browser bundle during the build, so trigger a new deployment after changing them.

Apply all pending SQL migrations to that same Supabase project. In particular, `20261010140000_enable_dashboard_realtime.sql` adds `tasks`, `task_submissions`, and `cr_profiles` to the `supabase_realtime` publication, which the dashboard's live updates require. The Supabase anon key is intended for browser use; access must be controlled by Supabase RLS policies.

If live changes still do not arrive after redeploying and applying migrations, check the browser console for `Dashboard realtime subscription failed`, and confirm the Vercel deployment uses the expected Supabase project URL. A successful connection logs `Dashboard realtime subscription connected.`

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
