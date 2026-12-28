// Factory builds the uploaded workspace from the repository root. Vercel CLI
// builds from apps/web. Both entry points use the same preview-only handler.
export { default } from "../apps/web/api/preview.js";
