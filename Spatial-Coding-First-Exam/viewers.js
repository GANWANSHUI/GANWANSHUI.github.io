(() => {
  'use strict';
  const byId = id => document.getElementById(id);

  // On small screens, keep the reader's place while they inspect a dense figure.
  function setupFigureView() {
    const dialog = byId('figure-view');
    if (!dialog.showModal) return;
    const pan = byId('figure-pan');
    const image = pan.querySelector('img');
    const controls = dialog.querySelectorAll('[data-scale]');
    function zoom(scale) {
      const factor = scale / Number(dialog.dataset.scale || 1);
      const x = (pan.scrollLeft + pan.clientWidth / 2) * factor;
      const y = (pan.scrollTop + pan.clientHeight / 2) * factor;
      image.style.width = scale * 100 + '%';
      dialog.dataset.scale = scale;
      controls.forEach(button => button.setAttribute('aria-pressed', String(+button.dataset.scale === scale)));
      pan.scrollTo(x - pan.clientWidth / 2, y - pan.clientHeight / 2);
    }
    controls.forEach(button => button.onclick = () => zoom(+button.dataset.scale));
    byId('figure-close').onclick = () => dialog.close();
    for (const link of document.querySelectorAll('.overview-original, .sim-transfer > a')) {
      link.addEventListener('click', event => {
        if (!matchMedia('(max-width: 760px)').matches || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        const original = link.querySelector('img');
        image.alt = original.alt;
        image.width = original.width;
        image.height = original.height;
        image.src = byId('figure-file').href = link.href;
        dialog.showModal();
        zoom(2);
        pan.scrollTo(0, 0);
      });
    }
  }
  setupFigureView();

  function setupSectionNav() {
    const menu = byId('menu-toggle');
    const nav = byId('section-nav');
    const links = [...nav.querySelectorAll('a')];
    const sections = links.map(link => document.querySelector(link.hash));
    const narrow = matchMedia('(max-width: 1180px)');
    const header = menu.closest('header');

    function setOpen(open) {
      menu.setAttribute('aria-expanded', String(open));
      nav.hidden = narrow.matches && !open;
    }
    function updateLayout() {
      menu.hidden = !narrow.matches;
      setOpen(false);
    }
    menu.onclick = () => setOpen(menu.getAttribute('aria-expanded') !== 'true');
    nav.addEventListener('click', event => {
      const link = event.target.closest('a');
      if (link && narrow.matches) {
        setOpen(false);
        const heading = document.querySelector(link.hash).querySelector('h1, h2');
        heading.tabIndex = -1;
        heading.focus({preventScroll: true});
      }
    });
    document.addEventListener('click', event => {
      if (!header.contains(event.target)) setOpen(false);
    });
    header.addEventListener('focusout', event => {
      if (!header.contains(event.relatedTarget)) setOpen(false);
    });
    header.addEventListener('keydown', event => {
      if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
        setOpen(false);
        menu.focus();
      }
    });
    narrow.addEventListener('change', updateLayout);
    updateLayout();

    let scheduled = false;
    function markSection() {
      scheduled = false;
      const boundary = header.offsetHeight + 0.2 * innerHeight;
      const atBottom = Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight - 1;
      const active = atBottom ? sections.length - 1 :
        sections.findLastIndex(section => section.getBoundingClientRect().top <= boundary);
      links.forEach((link, i) => {
        if (i === active) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    }
    function updateSection() {
      if (!scheduled) {
        scheduled = true;
        requestAnimationFrame(markSection);
      }
    }
    window.addEventListener('scroll', updateSection, {passive: true});
    window.addEventListener('resize', updateSection);
    window.addEventListener('load', updateSection);
    updateSection();
  }
  setupSectionNav();

  function startHeroCarousel() {
    const selection = [
      ['Driving', 'nuScenes/scene-0968', 'a tree-lined city street'],
      ['Room', 'ScanNet/scene0549_00', 'a blue sofa beside a table with flowers'],
      ['Tabletop', 'GraspNet/graspnet_scene_0122', 'a snack box, scissors and tools on a green tabletop'],
      ['Driving', 'KITTI/000013', 'a marked intersection bordered by trees'],
      ['Room', 'ScanNetpp/238b940049', 'a work surface and a yellow chair beside a doorway'],
      ['Tabletop', 'YCB_shared48/ycb_0017', 'food packages grouped on a wooden tabletop']
    ];
    const slides = selection.map(([domain, key, subject]) => ({
      domain, subject, scene: scenes.find(scene => scene.key === key)
    }));
    const plate = byId('hero-carousel');
    const controls = byId('hero-controls');
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let index = 0;
    let playing = !motion.matches;
    let visible = true;
    let timer;

    function schedule() {
      clearTimeout(timer);
      byId('hero-play').textContent = playing ? 'Pause' : 'Play';
      byId('hero-play').setAttribute('aria-label', playing ? 'Pause slideshow' : 'Play slideshow');
      byId('hero-position').setAttribute('aria-live', playing ? 'off' : 'polite');
      if (playing && visible && !document.hidden) timer = setTimeout(() => show(index + 1), 5000);
    }

    function show(next) {
      index = (next + slides.length) % slides.length;
      const {domain, subject, scene} = slides[index];
      byId('hero-input').src = scene.images.reference.rgb;
      byId('hero-render').src = scene.images.astra63_max.rgb;
      byId('hero-input').alt = 'Photograph of ' + subject;
      byId('hero-render').alt = 'GPT-6.3 Astra Max reconstruction of ' + subject;
      byId('hero-domain').textContent = domain;
      byId('hero-dataset').textContent = benchmark.datasets[scene.dataset];
      byId('hero-id').textContent = scene.scene_id;
      byId('hero-position').textContent = (index + 1) + ' / ' + slides.length;
      byId('inspect-scene').dataset.scene = scene.key;
      if (!motion.matches && next !== 0) {
        plate.querySelector('.hero-pair').animate([{opacity: 0.55}, {opacity: 1}], {duration: 340});
      }
      schedule();
    }

    function browse(offset) {
      playing = false;
      show(index + offset);
    }
    byId('hero-prev').onclick = () => browse(-1);
    byId('hero-next').onclick = () => browse(1);
    byId('hero-play').onclick = () => { playing = !playing; schedule(); };
    motion.addEventListener('change', () => {
      if (motion.matches) { playing = false; schedule(); }
    });
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      schedule();
    }).observe(plate);
    document.addEventListener('visibilitychange', schedule);
    controls.hidden = false;
    show(0);
  }
  startHeroCarousel();

  function setupGeometryWorkflow() {
    const section = byId('workflow');
    const modes = section.querySelectorAll('[data-geo-mode]');
    const dialog = byId('geo-dialog');
    let links = [], position = 0, domain = '', timer = null;

    for (const button of modes) {
      button.onclick = () => {
        const phase = button.dataset.geoMode;
        modes.forEach(item => item.setAttribute('aria-pressed', item === button));
        section.querySelectorAll('[data-phase]').forEach(item => { item.hidden = item.dataset.phase !== phase; });
      };
    }
    function show(index) {
      position = index;
      const img = links[index].querySelector('img');
      byId('geo-large').src = img.src;
      byId('geo-large').alt = img.alt;
      const caption = links[index].parentElement.querySelector('figcaption').textContent;
      byId('geo-dialog-title').textContent = domain + ' · ' + caption;
      byId('geo-prev').disabled = index === 0;
      byId('geo-next').disabled = index === links.length - 1;
    }
    function stop() {
      clearInterval(timer);
      timer = null;
      byId('geo-play').textContent = 'Play stages';
    }
    section.querySelectorAll('.geo-strip a').forEach(link => {
      link.onclick = event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        links = [...link.closest('.geo-strip').querySelectorAll('a')];
        domain = link.closest('article').querySelector('h3').textContent;
        show(links.indexOf(link));
        dialog.showModal();
      };
    });
    byId('geo-close').onclick = () => dialog.close();
    dialog.addEventListener('close', stop);
    byId('geo-prev').onclick = () => { stop(); show(position - 1); };
    byId('geo-next').onclick = () => { stop(); show(position + 1); };
    byId('geo-play').onclick = () => {
      if (timer) { stop(); return; }
      if (position === links.length - 1) show(0);
      byId('geo-play').textContent = 'Pause';
      timer = setInterval(() => {
        show(position + 1);
        if (position === links.length - 1) stop();
      }, 2500);
    };
  }
  setupGeometryWorkflow();

  const sceneSelect = byId('scene'), modelSelect = byId('gallery-model');
  const positions = {hard:'Lowest', middle:'Median', easy:'Highest'};
  const compactScenes = matchMedia('(max-width: 380px)');
  function labelScenes() {
    scenes.forEach((scene, i) => {
      const id = scene.scene_id.replace(/^graspnet_scene_/, '');
      const position = compactScenes.matches ? '' : ' · ' + positions[scene.position];
      sceneSelect.options[i].text = benchmark.datasets[scene.dataset] + ' · ' + id + position;
    });
  }
  scenes.forEach((_, i) => sceneSelect.add(new Option('', i)));
  compactScenes.addEventListener('change', labelScenes);
  labelScenes();
  const galleryName = model => configurationLabel(model.id, model.name);
  benchmark.models.forEach(model => modelSelect.add(new Option(galleryName(model), model.id)));
  sceneSelect.value = scenes.findIndex(scene => scene.key === 'ScanNet/scene0549_00');
  modelSelect.value = 'astra63_max';
  function drawGallery() {
    const scene = scenes[Number(sceneSelect.value)], model = modelSelect.value, kind = byId('modality').value;
    const reference = scene.images.reference[kind], prediction = scene.images[model]?.[kind];
    const modelName = modelSelect.selectedOptions[0].textContent;
    byId('ref').src = reference;
    byId('ref').alt = scene.scene_id + ' reference ' + kind;
    byId('pred').alt = modelName + ' ' + kind + ' reconstruction';
    byId('pred').hidden = !prediction;
    if (prediction) byId('pred').src = prediction;
    byId('wipe').querySelector('.pred-tag').textContent = prediction ? modelName : 'Output unavailable';
    byId('gallery-dataset').textContent = benchmark.datasets[scene.dataset] + ' · ' + positions[scene.position] + ' mean mIoU';
    byId('gallery-scene').textContent = scene.scene_id;
    byId('gallery-caption').textContent = modelName + ' · ' + byId('modality').selectedOptions[0].text +
      (kind === 'depth' ? ' · Display range 0–' + scene.depth_max_m.toFixed(1) + ' m' : '');
    const scores = scene.scores[model];
    byId('gallery-scores').innerHTML = [['miou','mIoU ↑'],['abs_rel','AbsRel ↓'],['lpips','LPIPS ↓']].map(([key, name]) => {
      const value = scores?.[key];
      const label = !Number.isFinite(value) ? '—' : key === 'miou' ? (100 * value).toFixed(2) + '%' : value.toFixed(3);
      return '<div><dt>' + name + '</dt><dd>' + label + '</dd></div>';
    }).join('');
    byId('legend').innerHTML = kind === 'semantic' ? scene.classes.map(c =>
      '<span><i style="background:rgb(' + c.color.join(',') + ')"></i>' + c.name + '</span>').join('') : '';
    for (const button of byId('thumbs').children) {
      const id = button.dataset.model, src = scene.images[id]?.[kind];
      const img = button.querySelector('img');
      if (src) img.src = src;
      img.hidden = !src;
      button.disabled = !src;
      button.setAttribute('aria-pressed', id === model);
    }
  }
  for (const model of benchmark.models) {
    const button = document.createElement('button');
    button.dataset.model = model.id;
    button.innerHTML = '<img alt="" loading="lazy"><span>' + galleryName(model) + '</span>';
    button.onclick = () => { modelSelect.value = model.id; drawGallery(); };
    byId('thumbs').append(button);
  }
  for (const input of [sceneSelect, modelSelect, byId('modality')]) input.onchange = drawGallery;
  byId('inspect-scene').onclick = event => {
    sceneSelect.value = scenes.findIndex(scene => scene.key === event.currentTarget.dataset.scene);
    modelSelect.value = 'astra63_max';
    byId('modality').value = 'rgb';
    byId('split').value = 50;
    byId('wipe').style.setProperty('--split', '50%');
    drawGallery();
  };
  byId('split').oninput = event => byId('wipe').style.setProperty('--split', event.target.value + '%');
  drawGallery();

  const films = [
    {file: 'V1_orange', task: 'Orange placement', caption: 'The clip shows the approach to the plate and ends before release.'},
    {file: 'V2_orange_apple', task: 'Orange and apple placement', caption: 'The fixed trajectory places both fruits on the plate.'},
    {file: 'V3_liquid_pouring', task: 'Liquid pouring', caption: 'The simulation-selected grasp supports the tilt and pour on hardware.'}
  ];
  const trials = [
    [0, 'Reconstruction + fixed replay', 'Success', '9 / 0', '107,923'],
    [0, 'Online RGB control', 'Success', '0 / 22', '218,333'],
    [1, 'Reconstruction + fixed replay', 'Success', '9 / 0', '173,101'],
    [1, 'Online RGB control', 'Success', '0 / 26', '321,762'],
    [2, 'RGB reconstruction + replay', 'Success', '9 / 0', '306,717'],
    [2, 'Online RGB control (trial 1)', 'Fail', '0 / 11', '93,606'],
    [2, 'Online RGB control (trial 2)', 'Fail', '0 / 26', '234,362']
  ];
  byId('robot-results').tBodies[0].innerHTML = trials.map(([id, mode, outcome, calls, tokens]) =>
    '<tr data-film="' + id + '"><td>' + films[id].task + '</td><td>' + mode + '</td><td class="' +
    outcome.toLowerCase() + '">' + outcome + '</td><td>' + calls + '</td><td>' + tokens + '</td></tr>').join('');
  const player = byId('robot-video');
  function selectFilm(id) {
    const film = films[id];
    player.pause();
    player.replaceChildren();
    player.poster = 'media/' + film.file + '.jpg';
    player.src = 'media/' + film.file + '.mp4';
    player.style.aspectRatio = '4/3';
    player.setAttribute('aria-label', film.task + ' fixed replay');
    if (id === 2) {
      const captions = document.createElement('track');
      Object.assign(captions, {kind: 'captions', label: 'English', srclang: 'en', src: 'media/pouring.vtt'});
      player.append(captions);
    }
    byId('video-caption').textContent = film.task + ' · 30 s, time-compressed. ' + film.caption;
    byId('grasp').hidden = id !== 2;
    [...byId('films').children].forEach((b, i) => b.setAttribute('aria-pressed', i === id));
    for (const row of byId('robot-results').tBodies[0].rows) row.classList.toggle('selected-run', Number(row.dataset.film) === id);
  }
  films.forEach((film, i) => {
    const button = document.createElement('button');
    button.innerHTML = '<img src="media/' + film.file + '.jpg" loading="lazy" alt=""><span><b>' + film.task + '</b><small>V' +
      (i + 1) + ' · 30 s · Fixed replay</small></span>';
    button.onclick = () => selectFilm(i);
    byId('films').append(button);
  });
  selectFilm(2);
})();
