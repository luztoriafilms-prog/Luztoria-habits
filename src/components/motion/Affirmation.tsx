import { parseKeywords } from '../../domain/vision';
import { GoldHighlight } from './GoldHighlight';

/** Texto de una afirmación con sus *palabras clave* encendiéndose en dorado. */
export function AffirmationText({ text }: { text: string }) {
  return (
    <>
      {parseKeywords(text).map((p, i) => (p.key ? <GoldHighlight key={i}>{p.text}</GoldHighlight> : <span key={i}>{p.text}</span>))}
    </>
  );
}
