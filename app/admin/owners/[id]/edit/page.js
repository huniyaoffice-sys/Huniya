import { Suspense } from "react";
import EditOwnerPage from "./edit-owner-page";

function EditOwnerRoute() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f7f6f2] px-6 py-14 text-center text-sm text-[#89877f]">
          Memuat data pemilik…
        </div>
      }
    >
      <EditOwnerPage />
    </Suspense>
  );
}

export default EditOwnerRoute;
