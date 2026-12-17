# web-dc

DesignCafe's dev server root. Astro allows one dev server per project folder, and HomeLane's runs from `../web`, so DesignCafe's starts here. Its config is `../web`'s, built for DesignCafe.

Nothing else lives here. The code, content and public files are all in `../web`. Run the server from `../web`:

```bash
npm run dev:dc
```

It serves DesignCafe on http://localhost:5202. `node_modules` and `package.json` here are links to `../web`'s: Astro reads the package list to know which packages to bundle, and without it the server starts but can't load its pages. `../web/astro.config.mjs` lets Vite serve `../web`, which sits outside this root. Astro keeps its working files, content store included, in `.astro/` here, apart from HomeLane's.
