/**
 * Real product screenshots only (no drawn mockups). Add a file to public/screenshots/ and an entry here; while the list
 * is empty the section renders nothing.
 */
export interface ProductShot {
  /** File name inside public/screenshots/. */
  file: string;
  alt: string;
  caption?: string;
  width: number;
  height: number;
}

export const PRODUCT_SHOTS: ProductShot[] = [];
