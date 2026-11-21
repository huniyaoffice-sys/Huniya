import { Suspense } from "react";
import OwnerDetailPage from "./owner-detail-page";

function OwnerDetailRoute() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f7f6f2] px-6 py-14 text-center text-sm text-[#89877f]">
          Memuat data pemilik…
        </div>
      }
    >
      <OwnerDetailPage />
    </Suspense>
  );
}

export default OwnerDetailRoute;
