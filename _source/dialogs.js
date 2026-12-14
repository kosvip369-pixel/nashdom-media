function show(id) {
  one('dialog[open]')?.close();
  const dialog = document.getElementById(id);
  dialog.showModal();
  if (id === 'video') {
    const video = one('video');
    video.poster = video.dataset.poster;
    video.play().catch(() => {});
  }
}
listen('[data-open]', el => show(el.dataset.open));
listen('.dismiss', el => el.closest('dialog').close());
all('dialog').forEach(dialog => dialog.addEventListener('click', e => {
  if (e.target !== dialog) return;
  const b = dialog.getBoundingClientRect();
  if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) dialog.close();
}));
one('#video')?.addEventListener('close', () => one('video').pause());
// Keep prices and the phone number visible even when the viewer pauses.
const movie = one('#video video');
if (movie && one('.movie-controls')) {
  const bar = one('.movie-controls'), toggle = one('.movie-toggle'), sound = one('.movie-sound');
  const seek = one('.movie-seek'), timer = one('.movie-time'), full = one('.movie-full');
  function showMovieState() {
    const paused = movie.paused || movie.ended;
    toggle.setAttribute('aria-label', movie.ended ? 'Смотреть снова' : paused ? 'Воспроизвести' : 'Пауза');
    toggle.querySelector('svg').innerHTML = paused ? '<use href="#i-play"/>' : '<path d="M8 5v14m8-14v14" stroke-width="4"/>';
    sound.setAttribute('aria-label', movie.muted ? 'Включить звук' : 'Выключить звук');
    sound.querySelector('.waves').setAttribute('d', movie.muted ? 'M16 9l6 6m0-6-6 6' : 'M16 8q4 4 0 8m3-11q7 7 0 14');
  }
  function showMovieTime() {
    const duration = Number.isFinite(movie.duration) ? movie.duration : Number(seek.max);
    const elapsed = movie.ended ? Math.round(duration) : Math.floor(movie.currentTime);
    const format = seconds => Math.floor(seconds/60) + ':' + String(seconds%60).padStart(2,'0');
    seek.max = duration;
    seek.value = movie.currentTime;
    timer.textContent = format(elapsed)+' / '+format(Math.round(duration));
    seek.setAttribute('aria-valuetext',timer.textContent);
  }
  function toggleMovie() {
    if (movie.paused) movie.play().catch(showMovieState);
    else movie.pause();
  }
  toggle.addEventListener('click',toggleMovie);
  movie.addEventListener('click',()=>{ if (!movie.controls) toggleMovie(); });
  sound.addEventListener('click',()=>{movie.muted=!movie.muted;});
  seek.addEventListener('input',()=>{movie.currentTime=Number(seek.value);});
  for (const name of ['play','pause','ended','volumechange']) movie.addEventListener(name,showMovieState);
  for (const name of ['timeupdate','loadedmetadata','ended']) movie.addEventListener(name,showMovieTime);
  if (!movie.requestFullscreen && !movie.webkitEnterFullscreen) full.hidden = true;
  full.addEventListener('click',async ()=>{
    movie.controls=true;
    try {
      if (movie.requestFullscreen) await movie.requestFullscreen();
      else movie.webkitEnterFullscreen();
    } catch {movie.controls=false;}
  });
  document.addEventListener('fullscreenchange',()=>{movie.controls=document.fullscreenElement===movie;});
  movie.addEventListener('webkitendfullscreen',()=>{movie.controls=false;});
  showMovieState();
  showMovieTime();
  movie.controls=false;
  bar.hidden=false;
}
