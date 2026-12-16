export type CalendarDate = `${number}-${number}-${number}`;

export interface GardenMemory {
  readonly id: string;
  readonly date: CalendarDate;
  readonly title: string;
  readonly text: string;
  readonly photo: string;
  readonly photoAlt: string;
}

export interface GardenJournal {
  readonly today: CalendarDate;
  readonly plantedOn: CalendarDate;
  readonly memories: readonly GardenMemory[];
}

export interface JournalRepository {
  read(): GardenJournal;
}
