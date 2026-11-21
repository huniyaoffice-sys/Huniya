import { Suspense } from "react";
import RoomFormPage from "../../room-form-page";

function EditRoomRoute() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f7f6f2] px-6 py-14 text-center text-sm text-[#89877f]">
          Loading room form…
        </div>
      }
    >
      <RoomFormPage editing />
    </Suspense>
  );
}

export default EditRoomRoute;
