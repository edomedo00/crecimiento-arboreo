import './presentation/styles.css';
import { GardenJournalReader } from './application/garden-journal';
import { DemoJournalRepository } from './infrastructure/demo-journal';
import { mountGarden } from './presentation/garden-app';

const root = document.querySelector<HTMLDivElement>('#app');
if (!root) throw new Error('No se encontró el contenedor de la aplicación.');

mountGarden(root, new GardenJournalReader(new DemoJournalRepository()));
