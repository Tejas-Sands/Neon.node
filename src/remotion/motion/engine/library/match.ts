// motion/engine/library/match.ts — story text -> library objects. Pure and
// deterministic: the same text, salt and used-set always give the same id.
import { hash } from "../rng";
import { CONCEPTS, type Concept } from "./concepts";

/** Every concept the text mentions, in table order (specific first). */
export const matchConcepts = (text: string): Concept[] => (text ? CONCEPTS.filter((c) => c.re.test(text)) : []);

/** The first object not in `used`, over the matched concepts in table order.
 * Within a concept the variants are tried from a salted start, wrapping, so
 * the same story draws its robot differently from seed to seed. Null when
 * nothing matches or every matching object is taken: a beat without an
 * object is better than a beat with a stranger. Never mutates `used`. */
export function pickObject(text: string, salt: number, used: ReadonlySet<string>): string | null {
  for (const concept of matchConcepts(text)) {
    const { objects } = concept;
    const start = Math.floor(hash(salt, CONCEPTS.indexOf(concept)) * objects.length);
    for (let k = 0; k < objects.length; k++) {
      const id = objects[(start + k) % objects.length];
      if (!used.has(id)) return id;
    }
  }
  return null;
}
