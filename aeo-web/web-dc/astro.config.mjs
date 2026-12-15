// DesignCafe's dev server. Astro runs one dev server per project folder, so DesignCafe starts from
// this folder while HomeLane runs from ../web. Everything else (code, content, public files) is in
// ../web: this config is ../web's, built for DesignCafe. Run from ../web: npm run dev:dc
import { brandConfig } from '../web/astro.config.mjs';
export default brandConfig('designcafe');
