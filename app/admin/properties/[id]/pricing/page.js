import { Suspense } from "react";
import PricingPage from "./pricing-page";

function PropertyPricingRoute() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f7f6f2] px-6 py-14 text-center text-sm text-[#89877f]">
          Memuat harga…
        </div>
      }
    >
      <PricingPage />
    </Suspense>
  );
}

export default PropertyPricingRoute;
