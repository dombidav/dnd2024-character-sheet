export interface DiagnosticEvent {
    type: 'diagnostic';
    severity: 'warning' | 'error';
    source: 'window' | 'promise' | 'foundry' | 'notification' | 'console';
    message: string;
    stack: string;
    dropped: number;
}
