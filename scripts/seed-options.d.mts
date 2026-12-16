export interface SeedOptions {
  mode: "reuse" | "new-account" | "from-env";
  dryRun: boolean;
  reset: boolean;
}

/** Parses the options of npm run db:seed, see seed-options.mjs. */
export declare function parseSeedOptions(argv: readonly string[]): SeedOptions;

/** DEMO_EMAIL and DEMO_PASSWORD from the given environment; throws when either one is empty. */
export declare function demoCredentials(env: Readonly<Record<string, string | undefined>>): { email: string; password: string };
