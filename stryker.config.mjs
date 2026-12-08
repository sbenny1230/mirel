// Mutation testing: Stryker makes small changes ("mutants") to the code, such
// as flipping `<` to `<=` or dropping a statement, and runs the tests against
// each one. A mutant the tests don't catch points at code that isn't really
// tested. Runs nightly; see the README's Code quality section.
/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
const config = {
  testRunner: 'jest',
  jest: { projectType: 'custom', enableFindRelatedTests: true },
  checkers: ['typescript'],
  tsconfigFile: 'tsconfig.json',
  // Same scope as the strict coverage thresholds in package.json.
  mutate: [
    'src/lib/{crypto,sync,model}/**/*.ts',
    '!src/lib/**/{index,types,sqlite-store,supabase-transport}.ts',
    '!src/lib/**/{testing,__tests__}/**',
  ],
  coverageAnalysis: 'perTest',
  reporters: ['clear-text', 'progress', 'html'],
  htmlReporter: { fileName: 'reports/mutation/index.html' },
  // `break` fails the run below this score. Baseline on 2026-12-08 was 69.0%;
  // raise it as surviving mutants get tests, never lower it.
  thresholds: { high: 90, low: 80, break: 68 },
  concurrency: 4,
  timeoutMS: 20000,
};

export default config;
