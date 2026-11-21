import { Suspense } from "react";
import RoomsPage from "./rooms-page";

function RoomTypesRoute() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f7f6f2] px-6 py-14 text-center text-sm text-[#89877f]">
          Loading room types…
        </div>
      }
    >
      <RoomsPage />
    </Suspense>
  );
}

export default RoomTypesRoute;
