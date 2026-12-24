-- Product photos: optional, additive columns. Existing rows keep NULL (no photo).
ALTER TABLE "product" ADD COLUMN     "imageWidth" INTEGER,
ADD COLUMN     "imageHeight" INTEGER,
ADD COLUMN     "imageAlt" TEXT,
ADD COLUMN     "imageCredit" TEXT,
ADD COLUMN     "imageSourceUrl" TEXT,
ADD COLUMN     "imageLicense" TEXT,
ADD COLUMN     "imageLicenseUrl" TEXT;
