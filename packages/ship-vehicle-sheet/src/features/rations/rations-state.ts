import { type RationBatch, type RationUsage } from './rations.types.js';

export function getRationDay(worldTime = game.time.worldTime): number {
    return Math.floor(
        worldTime / game.time.calendar.componentsToTime({ day: 1 }),
    );
}

export function planRationMeals(
    batches: readonly RationBatch[],
    fromDay: number,
    throughDay: number,
    dailyPortions: number,
) {
    const days = Math.max(0, throughDay - fromDay);
    const needed = days * dailyPortions;
    const usage: RationUsage[] = [];
    if (needed === 0)
        return { days, needed, eaten: 0, missing: 0, removedKg: 0, usage };

    const arrivals = new Set<number>([throughDay]);
    const available = [];
    for (const batch of batches) {
        if (
            !batch.portions ||
            batch.stockedDay >= throughDay ||
            (batch.expiresDay !== null && batch.expiresDay <= fromDay)
        )
            continue;
        if (batch.stockedDay > fromDay) arrivals.add(batch.stockedDay);
        available.push({ batch, portions: 0 });
    }
    available.sort(
        (a, b) =>
            (a.batch.expiresDay ?? Infinity) - (b.batch.expiresDay ?? Infinity),
    );

    // Between arrivals the available stock can be consumed in expiry order
    // using cumulative demand. No iteration over individual days or portions.
    let start = fromDay;
    let eaten = 0;
    for (const end of [...arrivals].sort((a, b) => a - b)) {
        let served = 0;
        for (const row of available) {
            const { batch } = row;
            if (batch.stockedDay > start || row.portions === batch.portions)
                continue;
            const deadline = Math.min(end, batch.expiresDay ?? end);
            const demand = (deadline - start) * dailyPortions - served;
            if (demand <= 0) continue;
            const used = Math.min(batch.portions - row.portions, demand);
            row.portions += used;
            served += used;
            if (served === (end - start) * dailyPortions) break;
        }
        eaten += served;
        start = end;
    }

    let removedKg = 0;
    for (const row of available) {
        if (row.portions === 0) continue;
        usage.push(row);
        removedKg += row.portions * row.batch.kgPerPortion;
    }
    return { days, needed, eaten, missing: needed - eaten, removedKg, usage };
}

export function applyRationMeals(
    batches: readonly RationBatch[],
    usage: readonly RationUsage[],
): RationBatch[] {
    const consumed = new Map(
        usage.map(({ batch, portions }) => [batch.id, portions]),
    );
    const remaining = [];
    for (const batch of batches) {
        const used = consumed.get(batch.id);
        if (used === undefined) remaining.push(batch);
        else if (used < batch.portions)
            remaining.push({ ...batch, portions: batch.portions - used });
    }
    return remaining;
}

export function forecastRations(
    batches: readonly RationBatch[],
    day: number,
    settledDay: number | null,
    aboard: number,
    forecastDays: number,
) {
    const forecastStart = Math.max(day, settledDay ?? day);
    const afterPending =
        settledDay !== null && settledDay < day && forecastDays > 0
            ? applyRationMeals(
                  batches,
                  planRationMeals(batches, settledDay, day, aboard).usage,
              )
            : batches;
    return planRationMeals(
        afterPending,
        forecastStart,
        forecastStart + forecastDays,
        aboard,
    );
}

export function getRationsContext(
    batches: readonly RationBatch[],
    day: number,
    settledDay: number | null,
    aboard: number,
    forecastDays: number,
) {
    let edible = 0;
    let expired = 0;
    const entries = batches.map((batch) => {
        const daysLeft =
            batch.expiresDay === null ? null : batch.expiresDay - day;
        const isExpired = daysLeft !== null && daysLeft <= 0;
        const isFuture = batch.stockedDay > day;
        if (isExpired) expired += batch.portions;
        else if (!isFuture) edible += batch.portions;
        return {
            ...batch,
            daysLeft,
            isExpired,
            isFuture,
            kg: batch.portions * batch.kgPerPortion,
        };
    });
    const pendingDays = settledDay === null ? 0 : Math.max(0, day - settledDay);
    const forecast = forecastRations(
        batches,
        day,
        settledDay,
        aboard,
        forecastDays,
    );
    return {
        edible,
        expired,
        entries,
        pendingDays,
        hasStarted: settledDay !== null,
        isRewound: settledDay !== null && settledDay > day,
        coverage: aboard > 0 ? Math.floor(edible / aboard) : '—',
        forecastDays,
        forecast,
    };
}
