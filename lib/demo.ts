import type { SupabaseClient } from "@supabase/supabase-js";
import type { Crate } from "./types";

// Two fully worked example cases, filed in a "Demo Cases" crate, so anyone
// trying the app sees it at its best right away. Both are real historical
// mysteries; the notes stick to well-documented facts and say so where
// sources disagree or where something is only a claim.

export const DEMO_CRATE_LABEL = "Demo Cases";

type DemoCard = {
  key: string;
  type: "note" | "source";
  title: string;
  body: string;
  url?: string;
  x: number;
  y: number;
};
type DemoString = { from: string; to: string; theory: string };
type DemoCase = { title: string; onDesk: boolean; cards: DemoCard[]; strings: DemoString[] };

const CASES: DemoCase[] = [
  {
    title: "The Mary Celeste",
    onDesk: true,
    cards: [
      {
        key: "ship", type: "note", title: "The ship", x: 80, y: 60,
        body: "American merchant brigantine. Left New York on 7 November 1872, bound for Genoa. Found drifting near the Azores on 4 December with nobody aboard, partly under sail and still seaworthy. Who found her: [[The Dei Gratia]].",
      },
      {
        key: "dei", type: "note", title: "The Dei Gratia", x: 780, y: 70,
        body: "The brigantine that spotted her. Captain David Morehouse sent men across, then had a salvage crew sail her about 800 miles to Gibraltar. Reports say Morehouse recognized the ship, which later fed suspicion. See [[The Gibraltar inquiry]].",
      },
      {
        key: "briggs", type: "note", title: "Captain Benjamin Briggs", x: 430, y: 40,
        body: "Experienced captain. Aboard with him: his wife Sarah, their two-year-old daughter Sophia, and seven crew. Ten people. None of them were ever found.",
      },
      {
        key: "log", type: "note", title: "Last log entry", x: 80, y: 430,
        body: "Dated 25 November 1872 (some sources say the 24th, with a draft entry on the 25th). It puts the ship near the Azores and mentions nothing unusual. She was found about ten days later, hundreds of miles away.",
      },
      {
        key: "cargo", type: "note", title: "The cargo", x: 780, y: 430,
        body: "1,701 barrels of industrial alcohol, still on board. Nine of them turned out to be empty when the cargo was unloaded. Plenty of food and water was left too, so why leave? See [[The missing lifeboat]].",
      },
      {
        key: "boat", type: "note", title: "The missing lifeboat", x: 430, y: 460,
        body: "The ship's only lifeboat was gone. Everyone seems to have left on purpose, in a hurry, and taken almost nothing with them. The crew's belongings were left behind.",
      },
      {
        key: "inquiry", type: "note", title: "The Gibraltar inquiry", x: 1130, y: 60,
        body: "A British vice admiralty court investigated. Authorities suspected foul play or fraud, including by the salvage crew, but no evidence was ever found.",
      },
      {
        key: "doyle", type: "note", title: "Conan Doyle's story", x: 1130, y: 450,
        body: "In 1884 a young Arthur Conan Doyle published a story about the ship, calling her the \"Marie Celeste\". The misspelling stuck, and so did plenty of invented details. Check everything against [[Mary Celeste (Wikipedia)]], not the legend.",
      },
      {
        key: "wiki", type: "source", title: "Mary Celeste (Wikipedia)", x: 1480, y: 250,
        url: "https://en.wikipedia.org/wiki/Mary_Celeste",
        body: "Overview of the voyage, the inquiry and the main theories, with references.",
      },
    ],
    strings: [
      {
        from: "cargo", to: "boat",
        theory: "Leaking alcohol fumes (or a small blast) convinced Briggs the cargo might explode, so everyone got into the lifeboat to wait at a safe distance. The line broke and the ship sailed off without them. A 2006 UCL experiment suggested such a fume explosion could leave almost no damage.",
      },
      {
        from: "dei", to: "inquiry",
        theory: "Salvage fraud? The court looked hard at the Dei Gratia's crew and found nothing.",
      },
      { from: "ship", to: "briggs", theory: "" },
      {
        from: "log", to: "boat",
        theory: "Whatever happened, it happened after the last entry. Ten days and hundreds of miles is a long time for an empty ship to sail on its own.",
      },
    ],
  },
  {
    title: "The Voynich Manuscript",
    onDesk: false,
    cards: [
      {
        key: "book", type: "note", title: "The manuscript", x: 80, y: 60,
        body: "An illustrated book of roughly 240 vellum pages, handwritten in a script nobody can read. Held at Yale's Beinecke Library as MS 408 since 1969. Named for [[Wilfrid Voynich]].",
      },
      {
        key: "voynich", type: "note", title: "Wilfrid Voynich", x: 440, y: 40,
        body: "Book dealer who acquired it in 1912, reportedly from a chest of books at the Villa Mondragone near Rome.",
      },
      {
        key: "dating", type: "note", title: "Carbon dating, 2009", x: 800, y: 70,
        body: "A University of Arizona team carbon-dated the vellum to the early 1400s (about 1404 to 1438). That ruled out older theories, like the one that it was written by Roger Bacon in the 1200s.",
      },
      {
        key: "plants", type: "note", title: "The plants", x: 440, y: 440,
        body: "Many pages show plants that don't clearly match any known species, alongside star charts and diagrams. Herbal in code, or beautiful nonsense?",
      },
      {
        key: "letter", type: "note", title: "The letter inside the cover", x: 80, y: 420,
        body: "The earliest record of the book is a letter found inside its covers, written in 1665 or 1666. It's the starting point for tracing who owned it before [[Wilfrid Voynich]].",
      },
      {
        key: "codebreakers", type: "note", title: "Codebreakers tried", x: 800, y: 420,
        body: "Professional cryptographers, including American and British codebreakers from both World Wars, have worked on it. Nobody has produced an accepted reading.",
      },
      {
        key: "wiki", type: "source", title: "Voynich manuscript (Wikipedia)", x: 1160, y: 240,
        url: "https://en.wikipedia.org/wiki/Voynich_manuscript",
        body: "Overview and history. Yale published scans of the whole manuscript online in 2020.",
      },
    ],
    strings: [
      {
        from: "dating", to: "voynich",
        theory: "The dating makes a modern forgery by Voynich himself very hard to argue. Someone would have needed centuries-old blank vellum.",
      },
      {
        from: "plants", to: "codebreakers",
        theory: "If the plants are real but disguised, the text might be a real herbal in cipher. If they're invented, maybe the text is too.",
      },
      { from: "book", to: "letter", theory: "" },
    ],
  },
];

// Builds the demo crate and its cases. Returns the new crate.
export async function loadDemo(db: SupabaseClient, ownerId: string, cratePosition: number): Promise<Crate> {
  const fail = (what: string, err: { message: string } | null) => {
    if (err) throw new Error(`Couldn't load the demo (${what}): ${err.message}`);
  };

  const { data: crate, error: crateErr } = await db
    .from("crates")
    .insert({ owner_id: ownerId, label: DEMO_CRATE_LABEL, position: cratePosition })
    .select()
    .single();
  fail("crate", crateErr);

  for (const [i, c] of CASES.entries()) {
    const { data: file, error: fileErr } = await db
      .from("case_files")
      .insert({
        owner_id: ownerId,
        title: c.title,
        crate_id: crate.id, // a desk demo case still "belongs" to the crate, so File away works
        crate_order: i,
        on_desk: c.onDesk,
        desk_position: -100 + i, // in front of everything already on the desk
      })
      .select()
      .single();
    fail("case", fileErr);

    const { data: cards, error: cardErr } = await db
      .from("entries")
      .insert(
        c.cards.map((card, order) => ({
          case_file_id: file.id,
          type: card.type,
          title: card.title,
          body: card.body,
          url: card.url ?? null,
          board_x: card.x,
          board_y: card.y,
          notebook_order: order,
        }))
      )
      .select();
    fail("cards", cardErr);

    // Match the new cards back to their keys by title (titles are unique per case)
    const idFor = (key: string) => {
      const title = c.cards.find((card) => card.key === key)!.title;
      return (cards as { id: string; title: string }[]).find((row) => row.title === title)!.id;
    };
    const { error: stringErr } = await db.from("connections").insert(
      c.strings.map((s) => ({
        case_file_id: file.id,
        from_entry: idFor(s.from),
        to_entry: idFor(s.to),
        theory_note: s.theory,
      }))
    );
    fail("strings", stringErr);
  }

  return crate as Crate;
}
