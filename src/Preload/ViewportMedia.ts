/** Marks media that fills the Provider viewport so its containing scrollports can release their gutters. */
export function trackViewportMedia(): void {
    const selector =
        'video, iframe[allowfullscreen], iframe[allow*="fullscreen" i]';
    const marker = 'data-kawaikara-viewport-media';
    // Allow for gutters already reserved by the document and a nested player.
    const gutterAllowance = 32;
    const media = new Set<Element>();
    let frame: number | undefined;

    /** Measures media boxes without changing player controls or adjacent scroll panes. */
    const update = (element: Element) => {
        const rect = element.getBoundingClientRect();
        const fillsViewport =
            rect.width > 0 &&
            rect.height > 0 &&
            rect.left <= gutterAllowance &&
            rect.right >= window.innerWidth - gutterAllowance &&
            rect.top <= gutterAllowance &&
            rect.bottom >= window.innerHeight - gutterAllowance;
        // Avoid repeated attribute writes on sites that observe their own DOM.
        if (element.hasAttribute(marker) !== fillsViewport)
            element.toggleAttribute(marker, fillsViewport);
    };

    /** Coalesces layout changes; detached players release observers and retained references. */
    const refresh = () => {
        frame = undefined;
        for (const element of media) {
            if (element.isConnected && element.matches(selector)) {
                update(element);
            } else {
                sizes.unobserve(element);
                visibility.unobserve(element);
                element.removeAttribute(marker);
                media.delete(element);
            }
        }
    };
    /** Schedules work only after a relevant DOM/media/layout event, never by polling. */
    const schedule = () => {
        frame ??= window.requestAnimationFrame(refresh);
    };
    const sizes = new ResizeObserver(schedule);
    const visibility = new IntersectionObserver(schedule, {
        threshold: [0, 0.95, 1],
    });

    /** Registers each attached media element once, including retained elements reinserted by an SPA. */
    const observe = (element: Element) => {
        if (!element.isConnected) return;
        if (!media.has(element)) {
            media.add(element);
            sizes.observe(element);
            visibility.observe(element);
        }
        schedule();
    };
    /** Searches only newly attached subtrees rather than rescanning the document on every mutation. */
    const discover = (root: ParentNode) => {
        if (root instanceof Element && root.matches(selector)) observe(root);
        root.querySelectorAll(selector).forEach(observe);
    };
    const mutations = new MutationObserver((records) => {
        for (const record of records) {
            if (record.type === 'childList') {
                for (const node of Array.from(record.addedNodes)) {
                    if (node instanceof Element) discover(node);
                }
                if (
                    record.removedNodes.length &&
                    [...media].some((element) => !element.isConnected)
                )
                    schedule();
            } else if (record.target instanceof Element) {
                const target = record.target;
                if (target.matches(selector)) observe(target);
                // A transform/class can move a same-size video without crossing an
                // intersection threshold. Ignore subtitles and unrelated UI updates.
                else if ([...media].some((element) => target.contains(element)))
                    schedule();
            }
        }
    });
    mutations.observe(document, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
            'class',
            'style',
            'hidden',
            'allow',
            'allowfullscreen',
        ],
    });

    /** Covers initial documents and installation after DOMContentLoaded. */
    const scan = () => discover(document);
    if (document.readyState === 'loading')
        document.addEventListener('DOMContentLoaded', scan, { once: true });
    else scan();
    window.addEventListener('resize', schedule);
    document.addEventListener('fullscreenchange', schedule);
    /** Resource events cover media whose initial layout is ready before a DOM mutation is delivered. */
    const onMedia = (event: Event) => {
        if (event.target instanceof Element && event.target.matches(selector))
            observe(event.target);
    };
    document.addEventListener('loadstart', onMedia, true);
    document.addEventListener('play', onMedia, true);
    document.addEventListener('load', onMedia, true);
}
