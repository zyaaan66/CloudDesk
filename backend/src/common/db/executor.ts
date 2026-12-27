import type { DrizzleDB } from '../../database/database.module.js';

export type Tx = Parameters<Parameters<DrizzleDB['transaction']>[0]>[0];

/** Either the shared database handle or an open transaction. */
export type Executor = DrizzleDB | Tx;
