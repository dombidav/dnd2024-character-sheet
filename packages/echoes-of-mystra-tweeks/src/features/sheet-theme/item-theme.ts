export function registerItemTheme(): void {
    Hooks.on('renderItemSheetV2', (sheet: unknown) => {
        if (!(sheet instanceof foundry.applications.sheets.ItemSheetV2)) return;
        const theme =
            foundry.applications.apps.DocumentSheetConfig.getSheetThemeForDocument(
                sheet.item,
            );
        if (theme || sheet.element.classList.contains('theme-dark')) return;
        sheet.element.classList.remove('theme-light');
        sheet.element.classList.add('theme-dark');
    });
}
