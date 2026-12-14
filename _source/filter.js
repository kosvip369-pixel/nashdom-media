const houses = all('[data-house]');
function clean(text) {
  return text.toLowerCase().replace(/ё/g,'е').replace(/(^|[^а-яa-z0-9])(г|удомля|улица|ул|проспект|пр-кт|пр-т|пр|пер|переулок|д|дом|корпус|корп|к)(?![а-яa-z])/g,' ').replace(/[^а-яa-z0-9/]+/g,' ').trim();
}
function filterHouses() {
  const query = clean(one('#address').value).split(/\s+/);
  let count = 0;
  houses.forEach(el => {
    const address = clean(el.querySelector('span').firstChild.textContent);
    el.hidden = !query.every(w => address.split(' ').some(t => /^\d/.test(w) ? t === w || t.startsWith(w+'/') || t.replace(/[а-я]$/,'') === w : t.includes(w)));
    if (!el.hidden) count++;
  });
  one('.results').scrollTop = 0;
  one('#found').textContent = count ? count+' '+plural(count,'дом','дома','домов') : 'Дом не найден. Проверьте улицу или попробуйте другой номер.';
}
one('#address').addEventListener('input', filterHouses);
