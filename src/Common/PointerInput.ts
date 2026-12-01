/** True only beyond the rectangle edges; an edge itself remains inside.
 * Uses DOM client coordinates for both React and native pointer events.
 */
export function isPointerOutsideBounds(
    event: Pick<MouseEvent, 'clientX' | 'clientY'>,
    bounds: Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>,
): boolean {
    return (
        event.clientX < bounds.left ||
        event.clientX > bounds.right ||
        event.clientY < bounds.top ||
        event.clientY > bounds.bottom
    );
}
