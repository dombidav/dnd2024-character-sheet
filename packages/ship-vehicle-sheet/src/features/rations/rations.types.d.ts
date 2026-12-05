export interface RationBatch {
    id: string;
    name: string;
    portions: number;
    kgPerPortion: number;
    stockedDay: number;
    expiresDay: number | null;
    costGp: number;
}

export interface RationUsage {
    batch: RationBatch;
    portions: number;
}
