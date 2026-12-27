import { RealShot } from './RealShot';
import { galleryShots, PRODUCT_SHOTS, type ProductShot } from '@/lib/productShots';

/** "See it": only the real shots no feature tab uses (e.g. team.png). Renders nothing when there are none. */
const ProductShots = ({ shots = PRODUCT_SHOTS }: { shots?: ProductShot[] }) => {
  const rest = galleryShots(shots);
  if (rest.length === 0) return null;
  return (
    <section aria-labelledby="home-shots" className="px-4 py-16 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1200px]">
        <h2 id="home-shots" className="text-3xl font-bold text-foreground">See it</h2>
        <ul className="mt-8 grid gap-6 md:grid-cols-2">
          {rest.map((s) => (
            <li key={s.id}><RealShot shot={s} minWidth={560} showCaption /></li>
          ))}
        </ul>
      </div>
    </section>
  );
};

export default ProductShots;
