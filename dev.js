// Suppress deprecation warnings
process.env.NODE_NO_WARNINGS = '1';
process.removeAllListeners('warning');

// Run Nuxt
process.argv.push('dev'); // Add the 'dev' command
import('./node_modules/nuxt/bin/nuxt.mjs').catch(err => {
  console.error('Error starting Nuxt:', err);
  process.exit(1);
});
