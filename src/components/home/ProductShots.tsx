import { PRODUCT_SHOTS, type ProductShot } from '@/lib/productShots';

const ProductShots = ({ shots = PRODUCT_SHOTS }: { shots?: ProductShot[] }) => {
  if (shots.length === 0) return null;
  return (
    <section aria-labelledby="home-shots" className="px-4 py-16 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <h2 id="home-shots" className="text-3xl font-bold text-foreground">See it</h2>
        <ul className="mt-8 grid gap-6 md:grid-cols-2">
          {shots.map((s) => (
            <li key={s.file}>
              <figure>
                <img src={`/screenshots/${s.file}`} alt={s.alt} width={s.width} height={s.height} loading="lazy"
                  className="h-auto w-full rounded-xl border border-border" />
                {s.caption && <figcaption className="mt-2 text-sm text-muted-foreground">{s.caption}</figcaption>}
              </figure>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

export default ProductShots;
