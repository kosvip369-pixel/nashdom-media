// The steel leaves slide independently. Move the poster only behind closed doors.
const scenes = [
  ['coffee.webp','Кофейня','Реклама кофе с собой и круассана в лифте'],
  ['flowers.webp','Цветы','Афиша цветочного магазина в лифте'],
  ['optics.webp','Оптика','Рекламный макет для салона оптики']
];
const lift = one('.gallery');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let slide = 0, targetSlide = 0, trip = 0, counter;
function variantsFor(src) {
  const name = src.split('.')[0];
  return name+'-480.webp 480w, '+name+'-800.webp 800w, '+src+' 1254w';
}
function displaySlide(next) {
  slide = next;
  const [src, name, alt] = scenes[next];
  one('#scene').srcset = variantsFor(src);
  one('#scene').src = src;
  one('#scene').alt = 'Визуализация. ' + alt;
  one('#slideName').textContent = name;
  one('#slideNum').textContent = String(next+1).padStart(2,'0');
  one('.line i').style.transform = 'translateX(' + next*100 + '%)';
}
function changeSlide(step, initial = false) {
  const turn = ++trip;
  lift.classList.add('started');
  targetSlide = (targetSlide + step + scenes.length) % scenes.length;
  clearInterval(counter);
  if (reduce.matches) {
    displaySlide(targetSlide);
    lift.classList.remove('moving','arrival');
    return;
  }
  const preload = new Image();
  preload.sizes = one('#scene').sizes;
  preload.srcset = variantsFor(scenes[targetSlide][0]);
  preload.src = scenes[targetSlide][0];
  const ready = preload.decode ? preload.decode().catch(() => {}) : Promise.resolve();
  lift.classList.toggle('arrival', initial);
  lift.classList.add('moving');
  let floor = initial ? 1 : 4;
  const indicate = () => {one('#level').textContent = String(floor).padStart(2, '0');};
  indicate();
  counter = setInterval(() => {
    floor = Math.min(7, floor+1);
    indicate();
    if (floor === 7) clearInterval(counter);
  }, initial ? 120 : 180);
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  Promise.all([pause(initial ? 810 : 730),Promise.race([ready,pause(1600)])]).then(() => {
    if (turn !== trip) return;
    displaySlide(targetSlide);
    lift.classList.remove('moving','arrival');
  });
}
listen('[data-step]', el => changeSlide(Number(el.dataset.step)));
listen('header .brand', () => {
  if (lift.getBoundingClientRect().top > -lift.clientHeight) changeSlide(0);
});
if (!location.hash || location.hash === '#home') {
  if ('IntersectionObserver' in window) {
    const entrance = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      entrance.disconnect();
      if (!trip) changeSlide(0,true);
    }, {threshold:.16});
    entrance.observe(lift);
  } else changeSlide(0,true);
}
let origin;
one('.visual').addEventListener('touchstart', e => {origin = e.touches[0];}, {passive:true});
one('.visual').addEventListener('touchend', e => {
  if (!origin) return;
  const dx = origin.clientX - e.changedTouches[0].clientX;
  if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(origin.clientY - e.changedTouches[0].clientY)) changeSlide(Math.sign(dx));
  origin = null;
});
