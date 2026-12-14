// Scroll scenes: every [data-px-scene] gets --p (0..1) while it passes through the viewport.
// All movement is CSS (see theme-assets/parallax.css); this file only measures progress.
export function parallax(host, scope) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const scenes = [...host.querySelectorAll('[data-px-scene]')];
  if (!scenes.length) return;

  const visible = new Set();
  let frame = 0;

  const update = () => {
    frame = 0;
    visible.forEach((scene) => {
      const rect = scene.getBoundingClientRect();
      const travel = Math.max(1, rect.height - window.innerHeight);
      const p = Math.min(1, Math.max(0, -rect.top / travel));
      scene.style.setProperty('--p', p.toFixed(4));
      const steps = scene.querySelectorAll('[data-px-step]').length;
      scene.dataset.pxStep = String(Math.min(steps - 1, Math.floor(p * steps)));
    });
  };
  const request = () => {
    if (!frame) frame = scope.frame(update);
  };

  const apply = () => {
    scenes.forEach((scene) => {
      scene.toggleAttribute('data-px-static', reduced.matches);
      if (reduced.matches) {
        scene.style.removeProperty('--p');
        delete scene.dataset.pxStep;
      }
    });
    if (!reduced.matches) request();
  };

  const observer = scope.intersection(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
      });
      if (!reduced.matches) request();
    },
    { rootMargin: '10% 0px' },
  );
  scenes.forEach((scene) => observer.observe(scene));

  scope.on(window, 'scroll', () => !reduced.matches && request(), { passive: true });
  scope.on(window, 'resize', () => !reduced.matches && request());
  scope.on(reduced, 'change', apply);
  apply();
}
