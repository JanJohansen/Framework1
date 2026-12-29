import type { Client } from "@f1/sdk";
import { printer } from "../types/index.ts";

/** In milliseconds. How long a page takes. */
const pageTime = 1000;

/** Announces the made-up printers, which print what is waiting for them. `stop` ends their timers. */
export function startPrinters(f1: Client): { stop(): void } {
  const stops = [
    startPrinter(f1, "large", { name: "Large printer", department: "Posters" }),
    startPrinter(f1, "fast", { name: "Fast printer", department: "Books" }),
    startPrinter(f1, "binder", { name: "Binder", department: "Books" }),
  ];
  return { stop: () => stops.forEach((stop) => stop()) };
}

function startPrinter(f1: Client, id: string, { name, department }: { name: string; department: string }): () => void {
  let state = { open: true, waiting: 0, printed: 0 };
  const outputs = () => ({ open: { value: state.open }, waiting: { value: state.waiting }, printed: { value: state.printed } });
  const change = (changes: Partial<typeof state>) => {
    state = { ...state, ...changes };
    object.patch({ outputs: outputs() });
  };
  const object = f1.announce(id, {
    type: [printer],
    name,
    tags: { department: [department] },
    outputs: outputs(),
    onInput: { open: (open) => change({ open }) },
    onCall: { print: ({ pages }) => change({ waiting: state.waiting + pages }) },
  });
  const timer = setInterval(() => {
    if (state.open && state.waiting > 0) change({ waiting: state.waiting - 1, printed: state.printed + 1 });
  }, pageTime);
  return () => clearInterval(timer);
}
