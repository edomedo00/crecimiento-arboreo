import type { GardenJournalReader } from '../application/garden-journal';
import type { CalendarDate, GardenMemory } from '../domain/memory';
import { createGardenScene } from '../scene/garden-scene';
import { icon } from './icons';
import { hueOf, withHue } from './leaf-hue';
import { defaultTreeSettings, readTreeSettings, structuralKeys, type TreeSettings } from '../scene/tree-settings';

const escape = (value: string): string => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[char]!);
const dateValue = (date: string): Date => new Date(`${date}T12:00:00`);
const fullDate = (date: string): string => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }).format(dateValue(date));

export function mountGarden(root: HTMLElement, journal: GardenJournalReader): void {
  let selectedDate = journal.today;
  let calendarMonth = journal.today.slice(0, 7);
  let notebookIndex = 0;
  let reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let previousFocus: HTMLElement | null = null;
  const settingsKey = 'garden.tree-appearance.v1';
  let treeSettings: TreeSettings = { ...defaultTreeSettings };
  try { treeSettings = readTreeSettings(JSON.parse(localStorage.getItem(settingsKey) ?? 'null')); } catch { /* Defaults work without storage. */ }
  let editorOpen = false;
  let previewGrowth = 1;
  let previewFrame = 0;
  let previewTimer = 0;
  const dateGrowth = () => {
    const start = dateValue(journal.plantedOn).getTime();
    const span = dateValue(journal.today).getTime() - start;
    return span > 0 ? Math.max(0, Math.min(1, (dateValue(selectedDate).getTime() - start) / span)) : 1;
  };
  const controls = [
    { key: 'height', label: 'Altura del árbol', min: 0.65, max: 1.3, step: 0.01, help: 'Altura del volumen donde crecen las ramas.', structural: true },
    { key: 'spread', label: 'Anchura de la copa', min: 0.5, max: 1.5, step: 0.01, help: 'Expande o estrecha la distribución de puntos guía.', structural: true },
    { key: 'trunkHeight', label: 'Tronco libre de ramas', min: 0.16, max: 0.48, step: 0.01, help: 'Proporción de altura reservada al tallo inicial.', structural: true },
    { key: 'attractionPoints', label: 'Puntos de atracción', min: 200, max: 1000, step: 50, help: 'Más puntos permiten explorar más detalles de la copa.', structural: true },
    { key: 'influenceRadius', label: 'Alcance de atracción', min: 1.2, max: 3.2, step: 0.05, help: 'Distancia máxima a la que un punto puede atraer una rama. En unidades de escena.', structural: true },
    { key: 'segmentLength', label: 'Longitud de paso', min: 0.14, max: 0.4, step: 0.01, help: 'Distancia que avanza cada nuevo segmento. En unidades de escena.', structural: true },
    { key: 'clearance', label: 'Distancia de ocupación', min: 1.2, max: 2.8, step: 0.1, help: 'Un punto alcanzado deja de atraer. Distancia expresada como múltiplo del paso.', structural: true },
    { key: 'upwardBias', label: 'Tendencia a subir', min: 0, max: 0.6, step: 0.01, help: 'Añade una preferencia vertical a la dirección de crecimiento.', structural: true },
    { key: 'thickness', label: 'Grosor de la madera', min: 0.5, max: 1.8, step: 0.01, help: 'Modifica los radios sin regenerar la estructura.', structural: false },
    { key: 'foliage', label: 'Cantidad de hojas', min: 0, max: 1, step: 0.01, help: 'Densidad de hojas sobre las ramillas terminales.', structural: false },
    { key: 'leafSize', label: 'Tamaño de las hojas', min: 0.5, max: 1.8, step: 0.01, help: 'Tamaño de las hojas individuales.', structural: false },
  ] as const;
  const controlMarkup = () => controls.map(control => `<div class="tree-control"><label for="tree-${control.key}">${control.label}</label><input id="tree-${control.key}" data-tree-setting="${control.key}" type="range" min="${control.min}" max="${control.max}" step="${control.step}" value="${treeSettings[control.key]}"></div>`).join('');
  const controlValue = (key: typeof controls[number]['key']): string => {
    const value = treeSettings[key];
    if (key === 'attractionPoints') return String(value);
    if (key === 'influenceRadius' || key === 'segmentLength') return `${value.toFixed(2)} u.`;
    if (key === 'clearance') return `${value.toFixed(1)} × paso`;
    return `${Math.round(value * 100)} %`;
  };

  root.innerHTML = `
    <main class="garden-shell">
      <div class="landscape" aria-label="Claro de un bosque en tres dimensiones">
        <canvas id="garden-canvas" aria-label="Árbol en un claro del bosque. Arrastra para observarlo desde otro ángulo."></canvas>
        <div class="canvas-fallback" hidden>${icon('sprout')}<p>El bosque necesita un navegador con WebGL.</p><span>Puedes explorar la libreta y el calendario.</span></div>
        <div class="paper-grain" aria-hidden="true"></div>
      </div>

      <aside class="tree-editor" id="tree-editor" aria-labelledby="editor-title" hidden>
        <header class="editor-heading"><h2 id="editor-title">Árbol</h2><button class="icon-button" id="close-editor" aria-label="Cerrar editor del árbol">${icon('close')}</button></header>
        <div class="editor-controls">
          <div class="tree-control"><label for="tree-growth">Tiempo de crecimiento</label><input id="tree-growth" type="range" min="0" max="100" step="1" value="100"></div>
          ${controlMarkup()}
          <div class="tree-control"><label for="tree-leaf-hue">Tono de hojas</label><input id="tree-leaf-hue" type="range" min="0" max="360" step="1" value="${hueOf(treeSettings.leafColor)}"></div>
        </div>
        <span class="sr-only" id="editor-status" role="status"></span>
      </aside>
      <div class="view-tools" aria-label="Controles del jardín">
        <button class="icon-button" id="reset-view" aria-label="Restablecer vista del jardín" title="Restablecer vista">${icon('compass')}</button>
        <button class="icon-button motion-button" id="toggle-motion" aria-label="${reducedMotion ? 'Activar' : 'Pausar'} movimiento del jardín" aria-pressed="${reducedMotion}" title="${reducedMotion ? 'Activar' : 'Pausar'} movimiento">${icon('wind')}</button>
      </div>

      <nav class="garden-dock" aria-label="Explorar el jardín">
        <button class="dock-item dock-current" type="button" id="garden-home" aria-label="Mi jardín" title="Mi jardín">${icon('sprout')}</button>
        <span class="dock-divider" aria-hidden="true"></span>
        <button class="dock-item" type="button" id="open-calendar" aria-label="Calendario" title="Calendario">${icon('calendar')}</button>
        <button class="dock-item open-notebook" type="button" aria-label="Mi libreta" title="Mi libreta">${icon('book')}</button>
        <button class="dock-item" type="button" id="open-editor" aria-label="Árbol" title="Editar árbol" aria-expanded="false" aria-controls="tree-editor">${icon('tree')}</button>
      </nav>

    </main>

    <dialog class="calendar-dialog paper-dialog" id="calendar-dialog" aria-labelledby="calendar-heading"></dialog>
    <dialog class="notebook-dialog paper-dialog" id="notebook-dialog" aria-labelledby="notebook-title"></dialog>
  `;

  const canvas = root.querySelector<HTMLCanvasElement>('#garden-canvas')!;
  let scene: ReturnType<typeof createGardenScene> | undefined;
  try {
    scene = createGardenScene(canvas);
    scene.setReducedMotion(reducedMotion);
    scene.setTreeSettings(treeSettings);
    scene.setGrowth(dateGrowth());
  } catch (error) {
    console.error('No se pudo inicializar el jardín 3D:', error);
    root.querySelector<HTMLElement>('.canvas-fallback')!.hidden = false;
  }

  const calendarDialog = root.querySelector<HTMLDialogElement>('#calendar-dialog')!;
  if (!scene) {
    root.querySelector<HTMLButtonElement>('#open-editor')!.disabled = true;
  }
  const notebookDialog = root.querySelector<HTMLDialogElement>('#notebook-dialog')!;

  function closeDialog(dialog: HTMLDialogElement): void {
    if (dialog.open) dialog.close();
  }

  function showDialog(dialog: HTMLDialogElement): void {
    previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialog.open) dialog.showModal();
  }

  for (const dialog of [calendarDialog, notebookDialog]) {
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeDialog(dialog);
    });
    dialog.addEventListener('close', () => { previousFocus?.focus(); });
  }

  function selectDate(date: CalendarDate): void {
    selectedDate = date;
    const historical = date !== journal.today;
    const home = root.querySelector<HTMLButtonElement>('#garden-home')!;
    home.innerHTML = icon(historical ? 'sun' : 'sprout');
    home.setAttribute('aria-label', historical ? 'Volver a hoy' : 'Mi jardín');
    home.title = historical ? 'Volver a hoy' : 'Mi jardín';
    root.querySelector('#open-calendar')!.setAttribute('aria-label', `Calendario, ${fullDate(date)}`);
    if (!editorOpen) scene?.setGrowth(dateGrowth());
  }

  function renderCalendar(): void {
    const [year, month] = calendarMonth.split('-').map(Number);
    const first = new Date(year, month - 1, 1, 12);
    const days = new Date(year, month, 0, 12).getDate();
    const offset = (first.getDay() + 6) % 7;
    const markedDays = journal.memoryDaysIn(calendarMonth);
    let cells = '<span class="calendar-blank" aria-hidden="true"></span>'.repeat(offset);
    for (let day = 1; day <= days; day++) {
      const date = `${calendarMonth}-${String(day).padStart(2, '0')}` as CalendarDate;
      const marked = markedDays.has(date);
      const disabled = date > journal.today || date < journal.plantedOn;
      cells += `<button type="button" class="calendar-day ${marked ? 'has-memory' : ''} ${date === selectedDate ? 'is-selected' : ''} ${date === journal.today ? 'is-today' : ''}" data-date="${date}" ${disabled ? 'disabled' : ''} ${date === journal.today ? 'aria-current="date"' : ''} aria-label="${fullDate(date)}${marked ? ', con recuerdos' : ''}${date === selectedDate ? ', fecha seleccionada' : ''}" ${date === selectedDate ? 'aria-pressed="true"' : 'aria-pressed="false"'}><span>${day}</span>${marked ? '<span class="memory-dot" aria-hidden="true"></span>' : ''}</button>`;
    }
    calendarDialog.innerHTML = `
      <header class="dialog-heading"><h2 id="calendar-heading">Calendario</h2><button class="icon-button close-dialog" aria-label="Cerrar calendario">${icon('close')}</button></header>
      <div class="calendar-month-nav"><button class="icon-button" id="previous-month" aria-label="Mes anterior" ${calendarMonth <= journal.plantedOn.slice(0, 7) ? 'disabled' : ''}>${icon('arrow')}</button><h3>${new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric' }).format(first)}</h3><button class="icon-button" id="next-month" aria-label="Mes siguiente" ${calendarMonth >= journal.today.slice(0, 7) ? 'disabled' : ''}>${icon('arrow', 'arrow-forward')}</button></div>
      <div class="calendar-weekdays" aria-hidden="true">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(day => `<span>${day}</span>`).join('')}</div>
      <div class="calendar-grid" role="group" aria-label="Fechas de ${calendarMonth}">${cells}</div>
      <div class="calendar-legend"><span><i></i>Con recuerdos</span><button class="text-link calendar-today" type="button">Hoy ${icon('sun')}</button></div>`;
    calendarDialog.querySelector('.close-dialog')!.addEventListener('click', () => closeDialog(calendarDialog));
    calendarDialog.querySelector('#previous-month')!.addEventListener('click', () => shiftMonth(-1));
    calendarDialog.querySelector('#next-month')!.addEventListener('click', () => shiftMonth(1));
    calendarDialog.querySelector('.calendar-today')!.addEventListener('click', () => { selectDate(journal.today); closeDialog(calendarDialog); });
    calendarDialog.querySelectorAll<HTMLButtonElement>('[data-date]').forEach(button => {
      button.addEventListener('click', () => {
        selectDate(button.dataset.date as CalendarDate);
        closeDialog(calendarDialog);
      });
    });
  }

  function shiftMonth(amount: number): void {
    const [year, month] = calendarMonth.split('-').map(Number);
    const next = new Date(year, month - 1 + amount, 1, 12);
    calendarMonth = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
    renderCalendar();
    calendarDialog.querySelector<HTMLButtonElement>(amount < 0 ? '#previous-month' : '#next-month')?.focus();
  }

  function renderEmptyNotebook(): void {
    notebookDialog.innerHTML = `
      <div class="notebook-spine" aria-hidden="true"></div><div class="notebook-binding" aria-hidden="true">${'<i></i>'.repeat(7)}</div>
      <div class="notebook-scroll"><header class="notebook-header"><span>${icon('book')} MI LIBRETA</span><button class="icon-button close-dialog" aria-label="Cerrar libreta">${icon('close')}</button></header>
      <div class="notebook-page empty-notebook"><p class="notebook-date">${fullDate(selectedDate)}</p><div class="empty-entry-mark" aria-hidden="true">${icon('leaf')}</div><h2 id="notebook-title">Un día por escribir</h2><p>No hay entradas para este día.</p><span>Tu jardín sigue aquí, también en los días tranquilos.</span></div></div>`;
    notebookDialog.querySelector('.close-dialog')!.addEventListener('click', () => closeDialog(notebookDialog));
  }

  function renderNotebook(memory: GardenMemory): void {
    notebookDialog.innerHTML = `
      <div class="notebook-spine" aria-hidden="true"></div><div class="notebook-binding" aria-hidden="true">${'<i></i>'.repeat(7)}</div>
      <div class="notebook-scroll">
        <header class="notebook-header"><span>${icon('book')} MI LIBRETA</span><button class="icon-button close-dialog" aria-label="Cerrar libreta">${icon('close')}</button></header>
        <div class="notebook-page">
          <p class="notebook-date">${fullDate(memory.date)}</p>
          <h2 id="notebook-title">${escape(memory.title)}</h2>
          <div class="notebook-writing">${memory.text.split('\n\n').map(paragraph => `<p>${escape(paragraph)}</p>`).join('')}</div>
          <figure class="notebook-photo"><span class="photo-tape" aria-hidden="true"></span><img src="${memory.photo}" alt="${escape(memory.photoAlt)}"></figure>
          <span class="notebook-doodle" aria-hidden="true">${icon('leaf')}</span>
        </div>
        <footer class="notebook-footer"><span class="sample-note">Entrada e imagen de ejemplo</span><div class="notebook-pagination"><button class="icon-button" id="older-memory" aria-label="Ver recuerdo anterior" ${notebookIndex === journal.memories.length - 1 ? 'disabled' : ''}>${icon('arrow')}</button><span>${journal.memories.length - notebookIndex} <i>/</i> ${journal.memories.length}</span><button class="icon-button" id="newer-memory" aria-label="Ver recuerdo siguiente" ${notebookIndex === 0 ? 'disabled' : ''}>${icon('arrow', 'arrow-forward')}</button></div></footer>
      </div>`;
    notebookDialog.querySelector('.close-dialog')!.addEventListener('click', () => closeDialog(notebookDialog));
    notebookDialog.querySelector('#older-memory')!.addEventListener('click', () => stepMemory(1));
    notebookDialog.querySelector('#newer-memory')!.addEventListener('click', () => stepMemory(-1));
  }

  function stepMemory(direction: number): void {
    notebookIndex = Math.max(0, Math.min(journal.memories.length - 1, notebookIndex + direction));
    const memory = journal.memories[notebookIndex];
    if (!memory) return;
    selectDate(memory.date);
    renderNotebook(memory);
    notebookDialog.querySelector<HTMLButtonElement>(direction > 0 ? '#older-memory' : '#newer-memory')?.focus();
  }

  function openNotebook(id?: string): void {
    const matchingMemory = id ? journal.memoryById(id) : journal.memoriesOn(selectedDate)[0];
    if (matchingMemory) {
      notebookIndex = journal.memories.findIndex(memory => memory.id === matchingMemory.id);
      renderNotebook(matchingMemory);
    } else {
      renderEmptyNotebook();
    }
    showDialog(notebookDialog);
  }

  const editor = root.querySelector<HTMLElement>('#tree-editor')!;
  const editorToggle = root.querySelector<HTMLButtonElement>('#open-editor')!;
  const growthInput = root.querySelector<HTMLInputElement>('#tree-growth')!;
  const editorStatus = root.querySelector<HTMLElement>('#editor-status')!;
  const updateGrowthLabel = () => {
    const percent = Math.round(previewGrowth * 100);
    growthInput.value = String(percent);
    growthInput.setAttribute('aria-valuetext', `${percent} por ciento del crecimiento visual`);
  };
  const syncControlLabels = () => {
    for (const control of controls) {
      root.querySelector<HTMLInputElement>(`#tree-${control.key}`)!.value = String(treeSettings[control.key]);
      root.querySelector<HTMLInputElement>(`#tree-${control.key}`)!.setAttribute('aria-valuetext', controlValue(control.key));
    }
    root.querySelector<HTMLInputElement>('#tree-leaf-hue')!.value = String(hueOf(treeSettings.leafColor));
  };
  const persistSettings = () => {
    try { localStorage.setItem(settingsKey, JSON.stringify(treeSettings)); editorStatus.textContent = ''; }
    catch { editorStatus.textContent = 'Los ajustes se conservan solo mientras esta página esté abierta.'; }
  };
  const schedulePreview = (structural = false) => {
    cancelAnimationFrame(previewFrame);
    window.clearTimeout(previewTimer);
    const update = () => {
      previewFrame = requestAnimationFrame(() => {
        scene?.setTreeSettings(treeSettings);
        scene?.setGrowth(editorOpen ? previewGrowth : dateGrowth());
      });
    };
    // Coalesce structural edits. Time, colour and foliage never rerun the solver.
    if (structural) previewTimer = window.setTimeout(update, 120); else update();
  };
  const setEditorOpen = (open: boolean) => {
    editorOpen = open;
    editor.hidden = !open;
    root.querySelector('.garden-shell')!.classList.toggle('is-editing', open);
    editorToggle.setAttribute('aria-expanded', String(open));
    if (open) {
      previewGrowth = dateGrowth(); updateGrowthLabel();
      scene?.setGrowth(previewGrowth);
      root.querySelector<HTMLButtonElement>('#close-editor')!.focus();
    } else {
      schedulePreview(); editorToggle.focus();
    }
  };
  editorToggle.addEventListener('click', () => setEditorOpen(!editorOpen));
  root.querySelector('#close-editor')!.addEventListener('click', () => setEditorOpen(false));
  editor.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); setEditorOpen(false); } });
  growthInput.addEventListener('input', () => {
    previewGrowth = Number(growthInput.value) / 100;
    updateGrowthLabel(); schedulePreview();
  });
  for (const control of controls) {
    root.querySelector<HTMLInputElement>(`#tree-${control.key}`)!.addEventListener('input', event => {
      treeSettings[control.key] = Number((event.target as HTMLInputElement).value);
      syncControlLabels(); schedulePreview(structuralKeys.some(key => key === control.key)); persistSettings();
    });
  }
  root.querySelector('#tree-leaf-hue')!.addEventListener('input', event => {
    treeSettings.leafColor = withHue(treeSettings.leafColor, Number((event.target as HTMLInputElement).value));
    schedulePreview(); persistSettings();
  });
  syncControlLabels();

  root.querySelectorAll('.open-notebook').forEach(button => button.addEventListener('click', () => openNotebook()));
  root.querySelector('#open-calendar')!.addEventListener('click', () => {
    calendarMonth = selectedDate.slice(0, 7);
    renderCalendar();
    showDialog(calendarDialog);
  });
  root.querySelector('#garden-home')!.addEventListener('click', () => { selectDate(journal.today); scene?.resetView(); });
  root.querySelector('#reset-view')!.addEventListener('click', () => scene?.resetView());
  root.querySelector('#toggle-motion')!.addEventListener('click', event => {
    reducedMotion = !reducedMotion;
    scene?.setReducedMotion(reducedMotion);
    const button = event.currentTarget as HTMLButtonElement;
    button.setAttribute('aria-pressed', String(reducedMotion));
    button.setAttribute('aria-label', `${reducedMotion ? 'Activar' : 'Pausar'} movimiento del jardín`);
    button.title = `${reducedMotion ? 'Activar' : 'Pausar'} movimiento`;
  });

  window.addEventListener('pagehide', event => {
    if (!event.persisted) { cancelAnimationFrame(previewFrame); window.clearTimeout(previewTimer); scene?.dispose(); }
  });
}
