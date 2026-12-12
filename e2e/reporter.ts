import { stripVTControlCharacters } from 'util';
import type { FullResult, Reporter, TestCase, TestResult } from '@playwright/test/reporter';

/** One line when green; the error and trace path for each failure when red. */
export default class OneLineReporter implements Reporter {
  private passed = 0;
  private skipped = 0;
  private failures: string[] = [];
  private start = Date.now();

  onTestEnd(test: TestCase, result: TestResult) {
    if (result.status === 'passed') this.passed++;
    else if (result.status === 'skipped') this.skipped++;
    else {
      const trace = result.attachments.find((a) => a.name === 'trace')?.path;
      const message = stripVTControlCharacters(result.error?.message ?? result.status);
      this.failures.push(
        `FAIL ${test.titlePath().slice(2).join(' > ')}\n${message}\n${trace ? `trace: npx playwright show-trace ${trace}\n` : ''}`
      );
    }
  }

  onEnd(result: FullResult) {
    const secs = ((Date.now() - this.start) / 1000).toFixed(1);
    if (this.failures.length) process.stdout.write(`\n${this.failures.join('\n')}\n`);
    const skipped = this.skipped ? `, ${this.skipped} skipped` : '';
    process.stdout.write(
      `e2e ${result.status === 'passed' ? 'ok' : 'FAILED'}: ${this.passed} passed, ${this.failures.length} failed${skipped} (${secs}s)\n`
    );
  }

  printsToStderr() {
    return false;
  }
}
