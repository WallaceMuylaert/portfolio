import type { TextoCaso } from '../idiomas/pt';

// A fala de um cliente, com nome e função. Aparece no caso e na página do nicho dele.
export default function Depoimento({ texto, nome, papel }: NonNullable<TextoCaso['depoimento']>) {
  return (
    <figure className="depoimento">
      <blockquote>{texto}</blockquote>
      <figcaption><b>{nome}</b><br />{papel}</figcaption>
    </figure>
  );
}
