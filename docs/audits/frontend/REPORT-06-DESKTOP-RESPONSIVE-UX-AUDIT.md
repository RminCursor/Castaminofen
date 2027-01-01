# REPORT-06 — Desktop and Responsive UX Audit

## Desktop viewport coverage

The requested desktop viewports (1280×720, 1366×768, 1440×900, 1600×900, 1920×1080, 2560×1440) could not be rendered or captured. This report provides source-level desktop requirements and unverified risks.

## Application shell

- Desktop sidebar widths vary across layers: 244px in base, 248px in shell, 264px in reference and desktop rules.
- The source-level effective width depends on stylesheet loading and cascade order.
- Mobile switches to a bottom navigation at `max-width: 600px`.
- Tablet switches to a compact 76px sidebar at `max-width: 900px`.
- The global player is fixed, with the mobile player positioned above bottom navigation.

## Confirmed risks

1. The sidebar width is not owned by one token or canonical breakpoint.
2. The desktop CSS refinement is unimported, so collapsed sidebar and advanced desktop rules may not activate.
3. `overflow-x: clip` can mask rather than solve layout overflow.
4. Fixed/sticky topbar, sidebar, popovers, player, and dialogs can overlap; runtime z-index behavior is unverified.
5. `html` and `body` already clip horizontal overflow, making it harder to detect clipped content as an accessibility or usability defect.
6. The 2560px layout may rely on max-width behavior; source has 1280/1400/1560 maxima, so intentional wide-screen centering is possible but not browser-verified.

## Required browser matrix

- Desktop: 1280×720, 1366×768, 1440×900, 1600×900, 1920×1080, 2560×1440.
- Mobile/tablet: 320, 375, 390, 430, 768, 1024 px.
- Test each locale, expanded/collapsed sidebar, guest/member state, idle/active/expanded player, open menu, open dialog, long text, and loading/error/empty states.
