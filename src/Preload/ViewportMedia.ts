/** Marks media that fills the Provider viewport so its containing scrollports can release their gutters. */
export function trackViewportMedia(): void {
    const selector =
        'video, iframe[allowfullscreen], iframe[allow*="fullscreen" i]';
    const marker = 'data-kawaikara-viewport-media';
    // Allow for gutters already reserved by the document and a nested player.
    const gutterAllowance = 32;

    /** Measures only media boxes, leaving player controls and adjacent scroll panes alone. */
    const update = (element: Element) => {
        const rect = element.getBoundingClientRect();
        const fillsViewport =
            rect.left <= gutterAllowance &&
            rect.right >= window.innerWidth - gutterAllowance &&
            rect.top <= gutterAllowance &&
            rect.bottom >= window.innerHeight - gutterAllowance;
        element.toggleAttribute(marker, fillsViewport);
    };

    /** Resize and intersection changes cover theater mode, scrolling, and player layout transitions. */
    const updateEntries = (entries: readonly { target: Element }[]) => {
        for (const { target } of entries) {
            if (target.isConnected) {
                update(target);
            } else {
                sizes.unobserve(target);
                visibility.unobserve(target);
                target.removeAttribute(marker);
            }
        }
    };
    const sizes = new ResizeObserver(updateEntries);
    const visibility = new IntersectionObserver(updateEntries, {
        threshold: [0, 0.95, 1],
    });

    /** Observes initial players and media introduced by client-side navigation. */
    const observe = (element: Element) => {
        sizes.observe(element);
        visibility.observe(element);
        update(element);
    };
    /** Rechecks fixed-size players when the containing window changes size. */
    const scan = () => document.querySelectorAll(selector).forEach(observe);
    document.addEventListener('DOMContentLoaded', scan, { once: true });
    window.addEventListener('resize', scan);
    /** Media resource events also cover players created after the initial document is ready. */
    const onMedia = (event: Event) => {
        if (event.target instanceof Element && event.target.matches(selector))
            observe(event.target);
    };
    document.addEventListener('loadstart', onMedia, true);
    document.addEventListener('play', onMedia, true);
    document.addEventListener('load', onMedia, true);
}
