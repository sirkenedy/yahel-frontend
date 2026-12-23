import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { yahelTokens } from '@yahel/tokens/vite';
import { defineConfig, loadEnv } from 'vite';
import { assertReleaseAddresses, assertStandInsAllowed, assertSwitches } from './src/build/build-guards.ts';

const envDir = '../..';

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, envDir, 'VITE_');
  assertStandInsAllowed(command, env);
  assertReleaseAddresses(command, env);
  assertSwitches(command, env);
  return {
    envDir,
    // A layout's error screen travels with its screens rather than as a file of its own.
    plugins: [yahelTokens(), tanstackRouter({ target: 'react', autoCodeSplitting: true, codeSplittingOptions: { defaultBehavior: [['component', 'errorComponent'], ['pendingComponent'], ['notFoundComponent']] } }), react()],
    server: { port: 5175, strictPort: true },
    build: {
      sourcemap: true,
      target: 'es2022',
      // Each flow's screens travel as one file. They are small and shown one after another, so a file per
      // screen costs more to compress and to fetch than it saves; the entry still contains none of them.
      rolldownOptions: {
        output: {
          codeSplitting: {
            // Only the screens themselves: what they share with the entry stays where it is.
            includeDependenciesRecursively: false,
            groups: [
              { name: 'sign-in-steps', test: /features\/sign-in\/steps\/|routes\/signin\/.*tsr-split=component/ },
              { name: 'personal-steps', test: /features\/personal\/steps\/|routes\/personal\/.*tsr-split=component/ },
              // With what only the workspace flow uses: its provider's pieces, card rules and the parts drawn for an order.
              { name: 'business-steps', test: /features\/business\/steps\/|routes\/business\/.*tsr-split=component|ui\/src\/components\/flow\/(chips|order)\./ },
              // With the provider and its requests: they are used by nothing else.
              { name: 'admin-steps', test: /features\/admin\/(steps\/|admin-flow|requests|feedback|messages|validation)|routes\/admin\/.*tsr-split=component/ },
              // "Confirm it's you". Its search check stays in the entry.
              { name: 'confirm-steps', test: /features\/confirm\/(?!search\.)|routes\/challenge\/.*tsr-split=component/ },
              // The security client on its own: sign-in's passkey offer check uses it too, without the challenge's screens.
              { name: 'security-client', test: /api-client\/src\/security\.ts/ },
              // What only steps are built from, the whole-screen states among them: one file beside the first flow shown, not a dozen.
              { name: 'step-kit', test: /src\/flow\/(email-confirmation|step-frame|state-screen|resend-link|use-step-field|credentials|use-debounced-value|emailed-code-form|country-select|list-unavailable|birth-fields|birth-date|countries|dates)|ui\/src\/components\/flow\/(flow-field|code-input|choice|flow-select|flow-search-select|progress|suggestions)\./ },
              // The libraries the entry imports, apart from the app's own code: a deploy that changes only the app leaves this
              // file's address, and the browser's copy of it, as they were.
              { name: 'first-load-vendor', tags: ['$initial'], test: /node_modules[\\/]/ },
              // The app's own code the entry imports, in one file with it rather than a dozen small ones split by which lazy
              // screens also use them: the same code, loaded at the same moment, compresses better whole. Last, so the groups
              // above keep their own modules. (A negative priority is not lowest here: it took every module, libraries too.)
              { name: 'first-load', tags: ['$initial'] },
            ],
          },
        },
      },
    },
  };
});
