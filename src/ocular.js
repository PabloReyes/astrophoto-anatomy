import './ocular.css'

(() => {
  const root = document.getElementById('m31-designs');
  if (!root) return;
  const plates = [
    { file:'ocular', short:'Ocular', label:'Campo visual · interpretación', title:'Acerca<br><em>el ojo.</em>', text:'Busca el resplandor alargado entre las estrellas. Con el ojo adaptado a la oscuridad destaca el núcleo grisáceo de la galaxia.', caption:'Impresión visual a bajo aumento y con cielo oscuro. El aspecto depende del cielo, del ocular y del observador.', next:'Acoplar la cámara', tag:'OCULAR · BAJO AUMENTO' },
    { file:'light', short:'1 light', label:'El sensor · una exposición', title:'Treinta<br><em>segundos.</em>', text:'Coloca la cámara en el foco y abre el obturador durante 30 segundos. Esa foto del cielo es un light. Entre el grano ya se adivina el disco alrededor del núcleo.', caption:'Una toma simulada de 30 s. El grano aleatorio y algunos puntos calientes compiten con la galaxia.', next:'Reunir 64 lights', tag:'SENSOR · 1 × 30 S' },
    { file:'media', short:'64 lights', label:'Integración · tomas de 30 s', title:'Reúne<br><em>la luz.</em>', text:'Sigue la franja oscura junto al núcleo. Cada light trae grano distinto. Al promediar las tomas, el grano se atenúa y la franja se distingue mejor. Arrastra el control para volver a la primera toma.', caption:'Media sin calibrar de 64 lights. Con la misma curva de pantalla que una toma, el grano disminuye y persisten defectos fijos.', next:'Restar el dark maestro', tag:'MEDIA · 64 × 30 S' },
    { file:'dark', short:'Con dark', label:'Calibración · señal térmica', title:'Tapa el<br><em>telescopio.</em>', text:'A igual tiempo, ganancia y temperatura, un dark mide la huella térmica y el nivel electrónico de partida. Al restar su patrón maestro, los puntos calientes pierden intensidad.', caption:'Media de los mismos lights tras restar el dark maestro. El dark de igual duración ya incluye el bias.', next:'Corregir con el flat', tag:'CALIBRACIÓN · DARK' },
    { file:'flat', short:'Con flat', label:'Calibración · respuesta del campo', title:'Ilumina<br><em>por igual.</em>', text:'Un flat de luz uniforme delata esquinas oscuras y sombras de polvo. Restamos el bias del flat corto, lo normalizamos y dividimos por él cada light corregido de dark.', caption:'Media calibrada con dark y flat. La respuesta del campo se uniformiza. El bias se usó al preparar el flat corto.', next:'Reconstruir el color', tag:'CALIBRACIÓN · FLAT' },
    { file:'rgb', short:'RGB', label:'Color · tres bandas', title:'Aparece<br><em>el color.</em>', text:'Las estrellas más calientes emiten más luz azul que las frías en proporción a la roja. Los filtros del sensor miden esas diferencias. Al combinar los canales, fíjate en el núcleo dorado y en los brazos azulados.', caption:'Reconstrucción RGB de las mediciones RGGB. Los canales se estiman a partir de las intensidades vecinas.', next:'Estirar el brillo', tag:'COLOR · RGB' },
    { file:'revelado', short:'Revelado', label:'Pantalla · estirado de brillo', title:'Lee la<br><em>penumbra.</em>', text:'El estirado separa los tonos débiles. Sigue una banda de polvo hacia las afueras: cambia lo que distingues en pantalla y se conservan las medidas del sensor.', caption:'Mismos datos RGB con un estirado más intenso. El cambio afecta al brillo mostrado.', next:'Volver al ocular', tag:'IMAGEN · ESTIRADA' }
  ];
  const plateFolder = root.dataset.plates || 'placas/';
  const url = file => root.dataset[file] || plateFolder + file + '.webp';
  const options = plates.map((p,i)=>'<option value="'+i+'">'+p.short+'</option>').join('');
  const scope = root.querySelector('.scope-study');
  const nav = scope.querySelector('.observation-steps');
  const stack = createStackPlayer(scope);
  let current = 0;
  plates.forEach((p,i)=>{
    const b = document.createElement('button'); b.type='button'; b.textContent=p.short;
    b.addEventListener('click',()=>showStage(i)); nav.append(b);
  });
  function showStage(index) {
    current = index;
    const p = plates[index];
    scope.dataset.eye = String(index === 0);
    scope.querySelector('.stage-label').textContent = p.label;
    scope.querySelector('.stage-title').innerHTML = p.title;
    scope.querySelector('.stage-description').textContent = p.text;
    const img = scope.querySelector('.scope-image');
    img.src=url(p.file); img.alt=p.caption;
    scope.querySelector('.instrument-tag').textContent=p.tag;
    scope.querySelector('.scope-next').innerHTML=p.next+' <span aria-hidden="true">→</span>';
    Array.from(nav.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
    if (p.file === 'media') stack.enter();
    else stack.leave();
    if (p.file === 'light') stack.prepare();
  }
  scope.querySelector('.scope-next').addEventListener('click',()=>showStage((current+1)%plates.length));
  const start = root.dataset.start || new URLSearchParams(location.search).get('paso');
  showStage(Math.max(0, plates.findIndex(plate => plate.file === start)));
  const atlas = root.querySelector('.atlas-study');
  if (!atlas) return;
  const selectors = Array.from(atlas.querySelectorAll('select'));
  const presets = {ojo:[0,1],tiempo:[1,2],dark:[2,3],flat:[3,4],color:[4,5]};
  selectors.forEach(s=>s.innerHTML=options);
  function showPair(a,b) {
    [a,b].forEach((index,i)=>{
      const p=plates[index], select=selectors[i], fig=select.closest('figure');
      select.value=String(index); fig.querySelector('img').src=url(p.file);
      fig.querySelector('img').alt=p.caption; fig.querySelector('.caption').textContent=p.caption;
    });
    atlas.querySelectorAll('[data-pair]').forEach(button=>{
      const [x,y]=presets[button.dataset.pair];
      button.setAttribute('aria-pressed',String(x===a && y===b));
    });
  }
  selectors.forEach(s=>s.addEventListener('change',()=>showPair(...selectors.map(s=>Number(s.value)))));
  atlas.querySelectorAll('[data-pair]').forEach(b=>b.addEventListener('click',()=>showPair(...presets[b.dataset.pair])));
  showPair(1,2);
  const reverse=root.querySelector('.reverse-study');
  const field=reverse.querySelector('.probe-field');
  const select=reverse.querySelector('.under-select');
  select.innerHTML=options;
  reverse.querySelector('.finished-image').src=url('revelado');
  function setUnder(index) {
    const p=plates[index];select.value=String(index);
    const img=reverse.querySelector('.earlier-image');img.src=url(p.file);img.alt=p.caption;
    reverse.querySelector('.lens-label').textContent='Dentro · '+p.short;
    reverse.querySelector('.reverse-hint').textContent=p.caption;
  }
  select.addEventListener('change',()=>setUnder(Number(select.value)));setUnder(0);
  function move(x,y) {
    field.style.setProperty('--x',Math.max(0,Math.min(x,1))*100+'%');
    field.style.setProperty('--y',Math.max(0,Math.min(y,1))*100+'%');
  }
  function follow(e) {
    const b=field.getBoundingClientRect();
    move((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height);
  }
  field.addEventListener('pointerdown',e=>{field.setPointerCapture(e.pointerId);follow(e)});
  field.addEventListener('pointermove',e=>{if(field.hasPointerCapture(e.pointerId))follow(e)});
  const points=[[.56,.52],[.71,.66],[.28,.32],[.41,.7]];let point=0;
  reverse.querySelector('.relocate').addEventListener('click',()=>move(...points[++point%points.length]));
  if (globalThis.Tweak) {
    const state={diameter:25};
    const tweak=new Tweak({container:field,onChange:()=>field.style.setProperty('--diameter',state.diameter+'cqw')});
    tweak.addSlider(state,'diameter',{label:'Diámetro de la lupa',min:16,max:42,step:1,unit:'%'});
  }

  function createStackPlayer(study) {
    const film = study.querySelector('.stack-film');
    const panel = study.querySelector('.stack-panel');
    const range = panel.querySelector('.stack-range');
    const toggle = panel.querySelector('.stack-toggle');
    const plate = panel.querySelector('.arriving-light');
    const countLabel = panel.querySelector('.stack-count');
    const timeLabel = panel.querySelector('.stack-time');
    const status = panel.querySelector('.stack-status');
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const total = Number(range.max);
    const fps = 12;
    let active = false;
    let count = 0;
    let clock = 0;
    let arrival;

    function render(n, animate = false) {
      if (count === n) return;
      count = n;
      const seconds = 30 * n;
      const minutes = Math.floor(seconds / 60);
      const elapsed = [minutes ? minutes + ' min' : '', seconds % 60 ? '30 s' : ''].filter(Boolean).join(' ');
      countLabel.textContent = String(n).padStart(2, '0');
      timeLabel.textContent = elapsed;
      range.value = String(n);
      range.setAttribute('aria-valuetext', n + ' de 64 tomas, ' + elapsed);
      panel.style.setProperty('--progress', (n - 1) / (total - 1) * 100 + '%');
      study.style.setProperty('--depth', Math.min(5, Math.log2(n)) + 'px');
      const tile = n - 1;
      plate.style.backgroundPosition = (tile % 8) * 100 / 7 + '% ' + Math.floor(tile / 8) * 100 / 7 + '%';
      if (animate && !motion.matches) {
        arrival?.cancel();
        arrival = plate.animate([
          { transform: 'translate(36%, -32%) rotate(7deg)' },
          { transform: 'translate(0, 0) rotate(0deg)' }
        ], { duration: Math.min(150, 1000 / fps / film.playbackRate), easing: 'ease-out' });
      }
    }

    function updateButton() {
      let action = 'Continuar';
      if (!film.paused && !film.ended) action = 'Pausar';
      else if (count === total) action = 'Repetir';
      else if (count === 1) action = 'Apilar';
      toggle.textContent = action;
      toggle.dataset.action = action;
    }

    function tick() {
      if (!active || film.paused) return;
      const n = Math.min(total, 1 + Math.floor(film.currentTime * fps));
      render(n, true);
      // Give the first few noisy exposures time to register, then gather pace.
      const speed = n < 5 ? 0.5 : n < 13 ? 0.85 : 1.25;
      if (film.playbackRate !== speed) film.playbackRate = speed;
      clock = requestAnimationFrame(tick);
    }

    function play() {
      status.textContent = '';
      film.play().catch(() => { if (active) updateButton(); });
    }

    function prepare() {
      if (film.hasAttribute('src')) return;
      film.poster = url('light');
      film.src = root.dataset.sequence || plateFolder + 'apilado.webm';
      plate.style.backgroundImage = 'url("' + (root.dataset.negatives || plateFolder + 'lights.webp') + '")';
    }

    function unavailable() {
      // A browser without a decoder can still inspect the static final plate.
      film.hidden = true;
      panel.hidden = true;
      study.dataset.stacking = 'false';
    }

    function leave() {
      active = false;
      film.pause();
      cancelAnimationFrame(clock);
      arrival?.cancel();
      unavailable();
    }

    function enter() {
      prepare();
      if (film.error) { unavailable(); return; }
      active = true;
      study.dataset.stacking = 'true';
      panel.hidden = false;
      film.hidden = false;
      film.pause();
      film.currentTime = 0;
      film.playbackRate = 0.5;
      status.textContent = '';
      render(1);
      range.disabled = film.readyState < 1;
      updateButton();
      if (!motion.matches) play();
    }

    film.addEventListener('loadedmetadata', () => { range.disabled = false; });
    film.addEventListener('error', unavailable);
    film.addEventListener('play', () => {
      if (!active) { film.pause(); return; }
      cancelAnimationFrame(clock);
      updateButton();
      tick();
    });
    film.addEventListener('pause', () => {
      if (!active) return;
      if (film.paused) cancelAnimationFrame(clock);
      updateButton();
    });
    film.addEventListener('ended', () => {
      if (!active) return;
      render(total);
      updateButton();
      status.textContent = 'Apilado completo. 64 lights, 32 minutos de exposición.';
    });
    toggle.addEventListener('click', () => {
      if (!film.paused && !film.ended) {
        film.pause();
        status.textContent = 'En pausa con ' + count + ' tomas.';
        return;
      }
      if (count === total) { film.currentTime = 0; render(1); }
      play();
    });
    range.addEventListener('input', () => {
      film.pause();
      const selected = Number(range.value);
      film.currentTime = (selected - 0.5) / fps;
      render(selected);
      updateButton();
    });

    function pauseWhenHidden() {
      if (active && (document.hidden || study.closest('[hidden]'))) film.pause();
    }
    new MutationObserver(pauseWhenHidden).observe(study.closest('section'), { attributes:true, attributeFilter:['hidden'] });
    document.addEventListener('visibilitychange', pauseWhenHidden);
    motion.addEventListener('change', () => { if (motion.matches) film.pause(); });
    return { prepare, enter, leave };
  }
})();
