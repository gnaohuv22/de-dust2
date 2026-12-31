// Run this in a page with a video. It adds sheet(), which draws a grid of frames, each with its time in seconds, over the page.
window.sheet = async (from, to, count, columns = 4, crop = [0.1, 0.2, 0.8, 0.8]) => {
  const video = document.querySelector('video');
  if (!video?.videoWidth) return 'no video loaded yet';
  if (document.querySelector('.ad-showing')) return 'an ad is showing: wait and try again';
  video.pause(); video.muted = true;
  let canvas = document.getElementById('frame-sheet');
  if (!canvas) { canvas = document.createElement('canvas'); canvas.id = 'frame-sheet'; document.documentElement.append(canvas); }
  const [cx, cy, cw, ch] = crop, W = video.videoWidth, H = video.videoHeight;
  const w = Math.round(1920 / columns), h = Math.round(w * (ch * H) / (cw * W));
  canvas.width = w * columns; canvas.height = h * Math.ceil(count / columns);
  canvas.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;max-width:100vw;max-height:100vh;background:#000';
  const g = canvas.getContext('2d'); g.font = 'bold 24px sans-serif';
  for (let i = 0; i < count; i++) {
    const t = count > 1 ? from + (to - from) * i / (count - 1) : from, x = (i % columns) * w, y = Math.floor(i / columns) * h;
    const ready = new Promise(done => { video.addEventListener('seeked', done, { once: true }); setTimeout(done, 2500); });
    video.currentTime = t; await ready;
    await new Promise(done => setTimeout(done, 60));   // the new frame reaches the page a moment after the event
    g.drawImage(video, cx * W, cy * H, cw * W, ch * H, x, y, w, h);
    g.fillStyle = '#f00'; g.fillText(t.toFixed(2), x + 5, y + 24);
  }
  return `${count} frames, video ${W}x${H}`;
};
