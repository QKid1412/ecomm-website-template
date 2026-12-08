/**
 * Runs once when the server starts: logs configuration problems (variable names only, never
 * values), so a missing key shows in the deployment's logs before a customer finds it.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { checkEnv, formatEnvReport } = await import('./app/lib/env-check');
  const report = checkEnv(process.env);
  if (report.errors.length) console.error(formatEnvReport(report));
  else if (report.warnings.length) console.warn(formatEnvReport(report));
}
