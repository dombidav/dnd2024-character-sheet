import { type bridgeTools } from './bridge.ts';

export type BridgeTool = (typeof bridgeTools)[number];

export interface BridgeRequest {
    type: 'request';
    id: string;
    tool: BridgeTool;
    args: Record<string, unknown>;
    expiresAt: number;
}

export type BridgeResponse =
    | { type: 'response'; id: string; isOk: true; result: unknown }
    | { type: 'response'; id: string; isOk: false; error: string };

export interface BridgeArguments {
    required: Record<string, (value: unknown) => boolean>;
    optional?: Record<string, (value: unknown) => boolean>;
}
