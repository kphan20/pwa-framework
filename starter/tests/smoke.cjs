// Add app-specific assertions in run. Each test should use a fresh browser context.
import('../framework/scripts/browser.mjs')
  .then(({runBrowser})=>runBrowser())
  .catch(error=>{console.error(error);process.exitCode=1;});
