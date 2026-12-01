/** Toggles the current Netflix media element without activating the focused seek/return button.
 * Executed in the page world: all dependencies must stay inside this function.
 * Resolve the player anew on every action because PiP and navigation can replace it.
 */
export async function toggleNetflixPlayback(): Promise<boolean> {
  const isPlaybackRoute = /^\/watch\/[^/]+/.test(location.pathname);
  if (!isPlaybackRoute) return false;
  const candidates = Array.from(document.querySelectorAll('video'))
    .filter((video) => {
      if (!video.isConnected) return false;
      // Metadata may reset while the viewport/player is being rebuilt; do not wait for it.
      return Boolean(
        video.currentSrc || video.srcObject || video.getAttribute('src'),
      );
    })
    .sort((left, right) => {
      const leftBounds = left.getBoundingClientRect();
      const rightBounds = right.getBoundingClientRect();
      return (
        rightBounds.width * rightBounds.height -
        leftBounds.width * leftBounds.height
      );
    });
  const video = candidates[0];
  if (!video) return false;
  if (video.paused || video.ended) {
    if (video.ended) video.currentTime = 0;
    await video.play();
  } else {
    video.pause();
  }
  return true;
}
