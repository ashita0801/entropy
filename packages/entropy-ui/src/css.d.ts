/** Stylesheets imported for their side effect by shared components (bundled by each app's Vite). */
declare module '*.css';
/** Images imported by shared components resolve to their bundled URL (each app's Vite). */
declare module '*.webp' {
  const url: string;
  export default url;
}
