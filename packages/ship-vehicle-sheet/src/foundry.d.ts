import '@template/foundry-core';
import { type default as FoundryConfig } from '@client/config.mjs';

declare global {
    const CONFIG: FoundryConfig;
}
