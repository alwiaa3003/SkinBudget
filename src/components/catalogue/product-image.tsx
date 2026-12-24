import Image from "next/image";
import { cn } from "cn";
import type { CategoryValue } from "@/lib/vocabulary";
import type { ProductImageView } from "@/server/catalogue-queries";
import { ProductVisual } from "./product-visual";

/**
 * A product's photo where one may be shown (see data/catalogue/README.md), otherwise the
 * neutral category illustration. The photo fills the container's fixed box with
 * object-contain, so its aspect ratio is kept and nothing shifts while it loads. Callers size
 * the box (aspect ratio, width) through className, exactly as they do for ProductVisual.
 */
export function ProductImage({
  image,
  category,
  className,
  size = "md",
  sizes,
  preload = false,
}: {
  image: ProductImageView | null;
  category: CategoryValue;
  className?: string;
  size?: "sm" | "md" | "lg";
  /** The rendered width at each breakpoint, so the browser downloads a suitable file. */
  sizes: string;
  preload?: boolean;
}) {
  if (!image) return <ProductVisual category={category} size={size} className={className} />;
  return (
    <div className={cn("relative overflow-hidden bg-canvas", className)}>
      <Image
        src={image.url}
        alt={image.alt}
        fill
        sizes={sizes}
        preload={preload}
        className={cn("object-contain", size === "sm" && "p-2", size === "md" && "p-4", size === "lg" && "p-8")}
      />
    </div>
  );
}

/** The credit a photo's licence asks for: who took it, where it came from and its licence. */
export function ProductImageCredit({ image, className }: { image: ProductImageView; className?: string }) {
  if (!image.credit) return null;
  return (
    <p className={cn("text-xs text-muted-foreground", className)}>
      Photo:{" "}
      {image.sourceUrl ? (
        <a href={image.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-ink">
          {image.credit}
        </a>
      ) : (
        image.credit
      )}
      {image.license && (
        <>
          ,{" "}
          {image.licenseUrl ? (
            <a href={image.licenseUrl} target="_blank" rel="noopener noreferrer license" className="underline underline-offset-2 hover:text-ink">
              {image.license}
            </a>
          ) : (
            image.license
          )}
        </>
      )}
      . Cropped and resized.
    </p>
  );
}
