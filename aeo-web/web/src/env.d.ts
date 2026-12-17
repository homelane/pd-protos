/// <reference types="astro/client" />
declare module 'astro' {
  interface AstroClientDirectives {
    'client:assistant'?: string;
  }
}
declare global {
  /** The brand this build is for: 'homelane' or 'designcafe' (astro.config.mjs). */
  const __BRAND__: string;
  /** 'vercel' when built for Vercel (scripts/vercel-build.mjs), else '' (this Mac). */
  const __DEPLOY__: string;
}
export {};
