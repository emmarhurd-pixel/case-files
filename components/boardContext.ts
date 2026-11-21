import { createContext } from "react";
import type { Entry } from "@/lib/types";

// Lets a card ask the board to open the evidence viewer,
// without storing functions inside React Flow's node data.
export const BoardContext = createContext<{ view: (entry: Entry) => void }>({
  view: () => {},
});
