import Image from "next/image";
import { cn } from "cn";
import type { CategoryValue } from "@/lib/vocabulary";
import type { ProductImageView } from "@/server/catalogue-queries";
import { ProductVisual } from "./product-visual";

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
