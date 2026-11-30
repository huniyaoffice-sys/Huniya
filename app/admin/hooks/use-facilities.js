"use client";

import { useEffect, useState } from "react";
import {
  importLegacyFacilitiesAction,
  listFacilitiesAction,
} from "../facilities/actions";
import {
  clearLegacyFacilities,
  loadLegacyFacilities,
} from "../lib/mock-facilities";

export function useFacilities(initialFacilities = []) {
  const [facilities, setFacilities] = useState(initialFacilities);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const legacyFacilities = loadLegacyFacilities();
        if (legacyFacilities.length > 0) {
          const importResult =
            await importLegacyFacilitiesAction(legacyFacilities);
          if (importResult.status !== "success") {
            throw new Error(importResult.message);
          }
        }

        const result = await listFacilitiesAction();
        if (result.status !== "success") throw new Error(result.message);
        if (!active) return;

        setFacilities(result.facilities);
        clearLegacyFacilities();
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Fasilitas tidak dapat dimuat.",
          );
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, []);

  return { facilities, setFacilities, isLoading, error };
}
