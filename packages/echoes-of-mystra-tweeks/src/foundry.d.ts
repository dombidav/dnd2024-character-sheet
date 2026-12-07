import '@template/foundry-core';
import { type CampaignConfig } from './features/shared-vision/vision.types.js';

declare global {
    const CONFIG: CampaignConfig;
}
