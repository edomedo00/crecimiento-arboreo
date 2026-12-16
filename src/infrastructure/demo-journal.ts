import type { GardenJournal, JournalRepository } from '../domain/memory';

const demoJournal: GardenJournal = {
  today: '2026-12-16',
  plantedOn: '2026-07-03',
  memories: [
    { id: 'quiet-afternoon', date: '2026-12-16', title: 'Una tarde sin prisa', text: 'Hoy me quedé un rato mirando cómo se movía la luz entre las hojas.\n\nNo pasó nada extraordinario. Y, por alguna razón, eso hizo que quisiera guardar este día.\n\nA veces lo bonito es simplemente estar aquí.', photo: '/images/afternoon.svg', photoAlt: 'Ilustración de ejemplo: luz de tarde sobre un camino entre flores.' },
    { id: 'little-things', date: '2026-12-12', title: 'Las cosas pequeñas', text: 'Un paseo, una buena conversación y el cielo cambiando de color.\n\nQuiero acordarme de prestar atención a estas cosas. Las que no hacen ruido, pero se quedan.', photo: '/images/meadow.svg', photoAlt: 'Ilustración de ejemplo: un prado florido y montañas a lo lejos.' },
    { id: 'rain', date: '2026-12-08', title: 'Después de la lluvia', text: 'La tierra olía distinto esta mañana. Salí a caminar sin mirar la hora y encontré pequeñas gotas en todas las hojas.\n\nMe gusta pensar que también se puede empezar de nuevo así, despacio.', photo: '/images/rain.svg', photoAlt: 'Ilustración de ejemplo: vegetación húmeda junto a un estanque.' },
    { id: 'december', date: '2026-12-03', title: 'Llegó diciembre', text: 'La luz se ha vuelto más suave. Hoy hice una pausa y me regalé un momento para respirar.\n\nEste jardín ya empieza a sentirse como un lugar al que volver.', photo: '/images/afternoon.svg', photoAlt: 'Ilustración de ejemplo: un sendero iluminado por el sol.' },
    { id: 'november', date: '2026-11-21', title: 'Volver a caminar', text: 'Volví al sendero de siempre. Las mismas piedras, otra luz.\n\nHay lugares que cambian contigo aunque parezcan quedarse quietos.', photo: '/images/meadow.svg', photoAlt: 'Ilustración de ejemplo: flores en un paisaje abierto.' },
    { id: 'october', date: '2026-10-09', title: 'Una nueva rama', text: 'Hoy noté algo que no estaba antes: una pequeña rama buscando su sitio.\n\nEl tiempo hace su trabajo, incluso cuando no lo estamos mirando.', photo: '/images/rain.svg', photoAlt: 'Ilustración de ejemplo: un jardín junto al agua.' },
    { id: 'beginning', date: '2026-07-03', title: 'Todo empieza aquí', text: 'Hoy planté este pequeño comienzo.\n\nTodavía no sé cómo se verá dentro de un año. Me gusta que haya cosas que solo podemos descubrir esperando.', photo: '/images/meadow.svg', photoAlt: 'Ilustración de ejemplo: un pequeño claro rodeado de flores.' },
  ],
};

export class DemoJournalRepository implements JournalRepository {
  read(): GardenJournal { return demoJournal; }
}
