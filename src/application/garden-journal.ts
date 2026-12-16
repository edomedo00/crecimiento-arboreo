import type { CalendarDate, GardenMemory, JournalRepository } from '../domain/memory';

export class GardenJournalReader {
  private readonly journal;

  constructor(repository: JournalRepository) {
    this.journal = repository.read();
  }

  get today() { return this.journal.today; }
  get plantedOn() { return this.journal.plantedOn; }
  get memories() { return this.journal.memories; }

  memoriesOn(date: CalendarDate): readonly GardenMemory[] {
    return this.memories.filter(memory => memory.date === date);
  }

  memoryDaysIn(month: string): ReadonlySet<string> {
    return new Set(this.memories.filter(memory => memory.date.startsWith(month)).map(memory => memory.date));
  }

  memoryById(id: string): GardenMemory | undefined {
    return this.memories.find(memory => memory.id === id);
  }
}
