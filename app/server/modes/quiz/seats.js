// Bei manchen Fragearten bekommt jeder einen eigenen Eintrag. Reichen die für alle?
const NEEDS = {
  chain: (c) => [c.entries.length - 1, 'Einträge nach dem Startpunkt', 'Früher / Später'],
  quickfire: (c) => [c.prompts.length, 'Fragen', 'Quick Fire'],
  doodle: (c) => [c.doodles.length, 'Wörter', 'Doodle'],
};

/** Alle Fragen, die für so viele Spieler zu kurz sind, als fertige Sätze. */
export const shortages = (content, players) => content.questions.flatMap(({ content: c }, i) => {
  const [have, what, name] = NEEDS[c.kind]?.(c) ?? [Infinity];
  return have < players ? [`Frage ${i + 1} (${name}) hat nur ${have} ${what}.`] : [];
});
