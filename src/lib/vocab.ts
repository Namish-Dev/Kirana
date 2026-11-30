import type { Customer, Item, Vocabulary } from "./types";

export function buildVocabulary(customers: Customer[], items: Item[]): Vocabulary {
  return {
    customers: customers.map((c) => ({ name: c.name, aliases: c.aliases })),
    items: items.map((i) => ({ name: i.name, unit: i.unit, aliases: [...i.aliases, i.labels.en, i.labels.hi, i.labels.te] })),
  };
}
