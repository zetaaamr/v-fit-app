// Lets Node run the app's .ts modules directly: resolves extensionless
// relative imports (`./flex-limb`) to `./flex-limb.ts`, like the bundler does.
// Usage: node --import ./scripts/ts-resolve.mjs <script.ts>
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (/^\.\.?\//.test(specifier) && !/\.[cm]?[jt]sx?$/.test(specifier)) {
      try {
        return nextResolve(`${specifier}.ts`, context);
      } catch {
        // fall through to the normal resolution
      }
    }
    return nextResolve(specifier, context);
  },
});
