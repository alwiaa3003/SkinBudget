// Stand-in for the "server-only" package under Vitest. The real package throws when it's
// imported outside a React Server Components bundle, which is every test run.
export {};
