/*
 * Types of the Jest mock: the package's own types, plus the one helper the mock adds.
 * See jest/index.js for how to opt in.
 */
import type { VaultTokenizeResult } from '../dist/types/public';

export * from '../dist/types/public';

/* What every tokenize() in the mock resolves with from now on; no argument puts the default back. */
export declare function mockTokenizeResult(result?: VaultTokenizeResult): void;
