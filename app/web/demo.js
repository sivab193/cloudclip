const stage = document.querySelector('.hero-art');
if (CSS.supports('transform-style','preserve-3d')) {
  const note = '<span class="paper">Meet at 10:30</span>';
  const screen = '<b>CloudClip</b>' + note + '<i></i><i></i>';
  stage.insertAdjacentHTML('beforeend', `
    <div class="world" aria-hidden="true">
      <div class="mac"><div class="display">${screen}</div>
        <div class="base"><div class="keys">${'<u></u>'.repeat(60)}</div><div class="trackpad"></div></div>
      </div>
      <div class="handset">${screen}<small>✓ Received</small></div>
      <div class="parcel">${note}</div>
    </div>
    <button class="play" type="button">Pause demo</button>`);
  const button = stage.querySelector('button');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function pause(value) {
    stage.classList.toggle('paused', value);
    button.textContent = value ? 'Play demo' : 'Pause demo';
  }
  pause(reduced.matches);
  reduced.addEventListener('change', () => pause(reduced.matches));
  button.onclick = () => pause(!stage.classList.contains('paused'));
  stage.classList.add('ready');
}
