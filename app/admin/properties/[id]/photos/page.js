import { Suspense } from "react";
import PropertyPhotosPage from "./photos-page";

function PropertyPhotosRoute() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f7f6f2] px-6 py-14 text-center text-sm text-[#89877f]">
          Memuat foto properti…
        </div>
      }
    >
      <PropertyPhotosPage />
    </Suspense>
  );
}

export default PropertyPhotosRoute;
