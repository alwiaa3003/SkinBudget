import { NotFoundContent } from "@/components/shared/not-found-content";

export default function ProductNotFound() {
  return (
    <div className="page-container">
      <NotFoundContent
        title="We can't find that product"
        description="It may have been renamed or removed from the catalogue. Browse the full catalogue to find something similar."
      />
    </div>
  );
}
