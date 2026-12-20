import assert from 'node:assert/strict';
import { BlanketRunStore } from '../server/store';

async function main() {
  const store = new BlanketRunStore(null);
  console.log('Running Blanket Run automated concurrency suite...');

  const suite = await store.runAutomatedTestSuite();
  for (const tc of suite.results) {
    const marker = tc.passed ? 'PASS' : 'FAIL';
    console.log(`[${marker}] ${tc.id} — ${tc.name} (${tc.durationMs}ms)`);
    console.log(`       ${tc.detail}`);
  }

  assert.equal(
    suite.allPassed,
    true,
    `Expected all ${suite.totalTests} concurrency tests to pass, got ${suite.passedCount}/${suite.totalTests}`
  );
  console.log(`\nAll ${suite.passedCount}/${suite.totalTests} concurrency invariants verified.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
