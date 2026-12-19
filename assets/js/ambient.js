(() => {
  const canvas = document.getElementById('night-canvas');
  if (!canvas || !canvas.getContext) return;

  const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced) return;

  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let drops = [];
  let stars = [];
  let rafId = null;
  let isVisible = true;
  let isTabActive = !document.hidden;

  const resize = () => {
    const rect = canvas.parentElement.getBoundingClientRect();
    width = Math.max(1, Math.floor(rect.width));
    height = Math.max(1, Math.floor(rect.height));
    canvas.width = width;
    canvas.height = height;

    const dropCount = Math.min(44, Math.max(16, Math.floor(width / 34)));
    drops = Array.from({ length: dropCount }, () => ({
      x: Math.floor(Math.random() * width),
      y: Math.floor(Math.random() * height),
      len: 8 + Math.floor(Math.random() * 14),
      speed: 2.2 + Math.random() * 2.8,
      color: Math.random() > 0.78 ? 'rgba(240, 78, 200, 0.34)' : 'rgba(77, 243, 255, 0.28)',
    }));

    const starCount = Math.min(30, Math.max(12, Math.floor(width / 52)));
    stars = Array.from({ length: starCount }, () => ({
      x: Math.floor(Math.random() * width),
      y: Math.floor(Math.random() * (height * 0.58)),
      size: Math.random() > 0.8 ? 3 : 2,
      phase: Math.random() * Math.PI * 2,
      color: Math.random() > 0.82 ? '#f6c445' : '#b8f7ff',
    }));
  };

  const draw = (time) => {
    if (!isVisible || !isTabActive) {
      rafId = null;
      return;
    }

    ctx.clearRect(0, 0, width, height);

    // Twinkling pixel stars
    const t = time * 0.0022;
    for (const s of stars) {
      const alpha = 0.22 + 0.55 * (0.5 + 0.5 * Math.sin(t + s.phase));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = s.color;
      ctx.fillRect(s.x, s.y, s.size, s.size);
    }

    // Crisp vertical pixel rain streaks
    ctx.globalAlpha = 1;
    for (const d of drops) {
      ctx.fillStyle = d.color;
      ctx.fillRect(d.x, Math.floor(d.y), 2, d.len);
      d.y += d.speed;
      if (d.y > height + d.len) {
        d.y = -d.len - Math.floor(Math.random() * 60);
        d.x = Math.floor(Math.random() * width);
      }
    }

    rafId = window.requestAnimationFrame(draw);
  };

  const start = () => {
    if (rafId !== null || !isVisible || !isTabActive) return;
    rafId = window.requestAnimationFrame(draw);
  };

  const stop = () => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  resize();
  window.addEventListener('resize', resize, { passive: true });

  document.addEventListener('visibilitychange', () => {
    isTabActive = !document.hidden;
    if (isTabActive) start();
    else stop();
  });

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
        if (isVisible) start();
        else stop();
      },
      { threshold: 0.05 }
    );
    observer.observe(canvas);
  }

  start();
})();
