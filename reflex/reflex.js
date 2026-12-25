// Bewegt Spielfeld, Ball und Screenshots beim Scrollen. Speichert und sendet nichts.
(() => {
  const root = document.documentElement;
  root.classList.add('js');
  const tour = document.querySelector('.tour');
  const stage = tour.querySelector('.stage');
  const camera = tour.querySelector('#kamera');
  const flight = tour.querySelector('.flight');
  const ball = tour.querySelector('.ball');
  const chapters = [...tour.querySelectorAll('.chapter')];
  const shots = [...stage.querySelectorAll('.phone img')];
  const steps = [...tour.querySelectorAll('.steps a')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const wide = matchMedia('(min-width: 860px) and (min-height: 560px)');
  const length = flight.getTotalLength();
  // Blickpunkt auf dem Feld (x, y), Vergrößerung, Drehung. Feld: 50 Einheiten je Meter.
  const views = [
    [500, 330, 1.25, -14], [330, 420, 1.9, -26], [500, 350, 2.5, 8],
    [500, 130, 2.3, 0], [760, 300, 1.8, 24], [500, 420, 1.05, 90],
  ];
  let queued = false;

  function draw() {
    queued = false;
    const tops = chapters.map(item => item.offsetTop);
    const y = scrollY - tour.offsetTop + parseFloat(getComputedStyle(tour).paddingTop);
    let index = 0;
    while (index < tops.length - 1 && y >= tops[index + 1]) index += 1;
    const span = (tops[index + 1] ?? tour.offsetHeight) - tops[index];
    const part = Math.min(1, Math.max(0, (y - tops[index]) / span));
    const active = Math.min(chapters.length - 1, Math.round(index + part));
    shots.forEach((shot, at) => shot.classList.toggle('on', at === active));
    steps.forEach((step, at) => at + 1 === active ? step.setAttribute('aria-current', 'step') : step.removeAttribute('aria-current'));

    const ease = part * part * (3 - 2 * part);
    const from = views[calm.matches ? 0 : index];
    const to = views[calm.matches ? 0 : Math.min(index + 1, views.length - 1)];
    const [x, z, zoom, turn] = from.map((value, at) => value + (to[at] - value) * ease);
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const scale = zoom * Math.max(height / 900, width / 1500);
    camera.setAttribute('transform',
      `translate(${width * (wide.matches ? .73 : .5)} ${height * .45}) rotate(${turn}) scale(${scale}) translate(${-x} ${-z})`);
    const done = calm.matches ? 1 : Math.min(1, (index + part) / (chapters.length - 1));
    const point = flight.getPointAtLength(length * done);
    ball.setAttribute('cx', point.x);
    ball.setAttribute('cy', point.y);
  }
  function queue() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(draw);
  }
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  calm.addEventListener('change', queue);
  draw();
})();
