import type { GardenJournalReader } from '../application/garden-journal';
import type { CalendarDate, GardenMemory } from '../domain/memory';
import { createGardenScene } from '../scene/garden-scene';
import { icon } from './icons';

const escape = (value: string): string => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[char]!);
const dateValue = (date: string): Date => new Date(`${date}T12:00:00`);
const fullDate = (date: string): string => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }).format(dateValue(date));

export function mountGarden(root: HTMLElement, journal: GardenJournalReader): void {
  let selectedDate = journal.today;
  let calendarMonth = journal.today.slice(0, 7);
  let notebookIndex = 0;
  let reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let previousFocus: HTMLElement | null = null;

  root.innerHTML = `
    <main class="garden-shell">
      <div class="landscape" aria-label="Jardín abierto en tres dimensiones">
        <canvas id="garden-canvas" aria-label="Árbol de muestra en un jardín. Arrastra para observarlo desde otro ángulo."></canvas>
        <div class="canvas-fallback" hidden>${icon('sprout')}<p>El jardín necesita un navegador con WebGL.</p><span>Puedes explorar la libreta y el calendario.</span></div>
        <div class="paper-grain" aria-hidden="true"></div>
      </div>

      <div class="view-tools" aria-label="Controles del jardín">
        <button class="icon-button" id="reset-view" aria-label="Restablecer vista del jardín" title="Restablecer vista">${icon('compass')}</button>
        <button class="icon-button motion-button" id="toggle-motion" aria-label="${reducedMotion ? 'Activar' : 'Pausar'} movimiento del jardín" aria-pressed="${reducedMotion}" title="${reducedMotion ? 'Activar' : 'Pausar'} movimiento">${icon('wind')}</button>
      </div>

      <nav class="garden-dock" aria-label="Explorar el jardín">
        <button class="dock-item dock-current" type="button" id="garden-home">${icon('sprout')}<span>Mi jardín</span></button>
        <span class="dock-divider" aria-hidden="true"></span>
        <button class="dock-item" type="button" id="open-calendar">${icon('calendar')}<span>Calendario</span></button>
        <button class="dock-item open-notebook" type="button">${icon('book')}<span>Mi libreta</span></button>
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
    scene.setPreviewStage('mature');
  } catch (error) {
    console.error('No se pudo inicializar el jardín 3D:', error);
    root.querySelector<HTMLElement>('.canvas-fallback')!.hidden = false;
  }

  const calendarDialog = root.querySelector<HTMLDialogElement>('#calendar-dialog')!;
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
    home.innerHTML = `${icon(historical ? 'sun' : 'sprout')}<span>${historical ? 'Volver a hoy' : 'Mi jardín'}</span>`;
    root.querySelector('#open-calendar')!.setAttribute('aria-label', `Calendario, ${fullDate(date)}`);
    // Three visual mockups only. The real continuous growth model belongs to stage 2.
    scene?.setPreviewStage(date < '2026-09-01' ? 'young' : date < '2026-11-01' ? 'growing' : 'mature');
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
    selectDate(memory.date);
    renderNotebook(memory);
    notebookDialog.querySelector<HTMLButtonElement>(direction > 0 ? '#older-memory' : '#newer-memory')?.focus();
  }

  function openNotebook(id?: string): void {
    const matchingMemory = id ? journal.memoryById(id) : journal.memoriesOn(selectedDate)[0];
    notebookIndex = Math.max(0, journal.memories.findIndex(memory => memory.id === matchingMemory?.id));
    const memory = journal.memories[notebookIndex];
    if (selectedDate !== memory.date) selectDate(memory.date);
    renderNotebook(memory);
    showDialog(notebookDialog);
  }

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
    if (!event.persisted) scene?.dispose();
  });
}
