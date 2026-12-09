"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";
import AdminIcon from "../admin/components/admin-icon";
import Filter from "../component/Filter/filter";
import SearchResultCard from "../search/search-result-card";
import { PROPERTY_TYPES, getPropertyTypeLabel } from "../../lib/property-types";

gsap.registerPlugin(useGSAP, ScrollToPlugin);

const DEFAULT_RADIUS_KM = 5;
const DEFAULT_MAX_PRICE = 3_000_000;
const MIN_RADIUS_KM = 1;
const MAX_RADIUS_KM = 20;
const MIN_PRICE = 0;
const MAX_PRICE = 10_000_000;
const COMPACT_HEADER_HEIGHT = 72;
const LOCATION_SERVICE_ERROR =
  "Layanan lokasi sedang bermasalah. Coba lagi sebentar.";
const HERO_DURATION = 0.7;
const SEARCH_SCROLL_KEY = "huniya-home-search-scroll";
const FILTER_BREAKPOINT_PX = 640;
const FILTER_MOBILE_QUERY = `(max-width: ${FILTER_BREAKPOINT_PX - 1}px)`;
const FILTER_DESKTOP_QUERY = `(min-width: ${FILTER_BREAKPOINT_PX}px)`;
const FILTER_VIEWPORT_MARGIN = 12;
const FILTER_PANEL_WIDTH = 416;

function getParam(parameters, key) {
  if (parameters && typeof parameters.get === "function") {
    return parameters.get(key) || "";
  }
  const value = parameters?.[key];
  if (Array.isArray(value)) return value[0] || "";
  return typeof value === "string" ? value : "";
}

function parseBoundedNumber(value, { min, max, fallback, integer = false }) {
  if (typeof value !== "string" || !/^\d+(?:\.\d+)?$/.test(value)) {
    return fallback;
  }

  const parsed = Number(value);
  if (
    !Number.isFinite(parsed) ||
    parsed < min ||
    parsed > max ||
    (integer && !Number.isInteger(parsed))
  ) {
    return fallback;
  }
  return parsed;
}

function parseSearchParameters(parameters) {
  const latitudeValue =
    getParam(parameters, "latitude") || getParam(parameters, "lat");
  const longitudeValue =
    getParam(parameters, "longitude") || getParam(parameters, "lng");
  const latitude = Number(latitudeValue);
  const longitude = Number(longitudeValue);
  const hasCoordinates =
    latitudeValue !== "" &&
    longitudeValue !== "" &&
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180;
  const radiusKm = parseBoundedNumber(getParam(parameters, "radiusKm"), {
    min: MIN_RADIUS_KM,
    max: MAX_RADIUS_KM,
    fallback: DEFAULT_RADIUS_KM,
    integer: true,
  });
  const maxPrice = parseBoundedNumber(getParam(parameters, "maxPrice"), {
    min: MIN_PRICE,
    max: MAX_PRICE,
    fallback: DEFAULT_MAX_PRICE,
    integer: true,
  });
  const locationLabel = getParam(parameters, "locationLabel")
    .trim()
    .slice(0, 200);
  const propertyType = getParam(parameters, "propertyType");
  const selectedPropertyType = PROPERTY_TYPES.includes(propertyType)
    ? propertyType
    : null;

  return {
    radiusKm,
    maxPrice,
    propertyType: selectedPropertyType,
    locationQuery:
      locationLabel ||
      getParam(parameters, "address").trim().slice(0, 300),
    search: hasCoordinates
      ? {
          latitude,
          longitude,
          radiusKm,
          maxPrice,
          locationLabel: locationLabel || "Lokasi pilihan",
          propertyType: selectedPropertyType,
        }
      : null,
  };
}

function createSearchParameters(search) {
  const parameters = new URLSearchParams({
    latitude: String(search.latitude),
    longitude: String(search.longitude),
    radiusKm: String(search.radiusKm),
    maxPrice: String(search.maxPrice),
  });
  if (search.locationLabel) {
    parameters.set("locationLabel", search.locationLabel);
  }
  if (search.propertyType) {
    parameters.set("propertyType", search.propertyType);
  }
  return parameters;
}

function formatPrice(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

function SearchSkeleton() {
  return (
    <div
      aria-label="Memuat hasil pencarian"
      className="mt-8 animate-pulse space-y-4"
      role="status"
    >
      {[0, 1, 2].map((item) => (
        <div
          className="h-40 rounded-2xl bg-stone-200"
          key={item}
        />
      ))}
    </div>
  );
}

function readSavedScroll(frameRef) {
  try {
    const saved = window.sessionStorage.getItem(SEARCH_SCROLL_KEY);
    if (saved === null) return;
    window.sessionStorage.removeItem(SEARCH_SCROLL_KEY);
    const scrollY = Number(saved);
    if (Number.isFinite(scrollY) && scrollY >= 0) {
      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current);
      }
      frameRef.current = window.requestAnimationFrame(() => {
        frameRef.current = null;
        window.scrollTo(0, scrollY);
      });
    }
  } catch {}
}

export default function HomeSearch({ initialParams }) {
  const router = useRouter();
  const [initialSearch] = useState(() => parseSearchParameters(initialParams));
  const [viewState, setViewState] = useState(
    initialSearch.search ? "results" : "idle",
  );
  const [isHeroTransitioning, setIsHeroTransitioning] = useState(false);
  const [hasInitialResults] = useState(Boolean(initialSearch.search));
  const [locationQuery, setLocationQuery] = useState(initialSearch.locationQuery);
  const [radiusKm, setRadiusKm] = useState(initialSearch.radiusKm);
  const [maxPrice, setMaxPrice] = useState(initialSearch.maxPrice);
  const [propertyType, setPropertyType] = useState(initialSearch.propertyType);
  const [activeSearch, setActiveSearch] = useState(initialSearch.search);
  const [properties, setProperties] = useState([]);
  const [isLoading, setIsLoading] = useState(Boolean(initialSearch.search));
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [isCompactLocationFocused, setIsCompactLocationFocused] =
    useState(false);
  const [activeCompactOptionIndex, setActiveCompactOptionIndex] = useState(-1);
  const [locationError, setLocationError] = useState("");
  const [resultsError, setResultsError] = useState("");
  const [geocoding, setGeocoding] = useState({
    query: "",
    status: "idle",
    suggestions: [],
  });
  const [geocodingAttempt, setGeocodingAttempt] = useState(0);
  const [isLocationEditing, setIsLocationEditing] = useState(
    Boolean(initialSearch.locationQuery && !initialSearch.search),
  );

  const containerRef = useRef(null);
  const headerRef = useRef(null);
  const heroBackgroundRef = useRef(null);
  const heroContentRef = useRef(null);
  const heroLogoRef = useRef(null);
  const heroTaglineRef = useRef(null);
  const heroFormRef = useRef(null);
  const compactBarRef = useRef(null);
  const compactLogoRef = useRef(null);
  const compactLocationRef = useRef(null);
  const compactLocationInputRef = useRef(null);
  const filterButtonRef = useRef(null);
  const heroFilterButtonRef = useRef(null);
  const resultsRef = useRef(null);
  const cardsRef = useRef(null);
  const filterPanelRef = useRef(null);
  const backdropRef = useRef(null);
  const heroTimelineRef = useRef(null);
  const cardsTimelineRef = useRef(null);
  const filterTimelineRef = useRef(null);
  const scrollRestoreFrameRef = useRef(null);
  const heroIntroPendingRef = useRef(false);
  const filterChangePendingRef = useRef(false);
  const filterRefreshRef = useRef(false);
  const filterWasOpenRef = useRef(false);
  const filterFocusWasOpenRef = useRef(false);
  const requestIdRef = useRef(0);
  const requestControllerRef = useRef(null);
  const committedLocationRef = useRef(
    initialSearch.search?.locationLabel || initialSearch.locationQuery,
  );

  const fetchProperties = useCallback(async (search) => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    requestControllerRef.current?.abort();
    const controller = new AbortController();
    requestControllerRef.current = controller;
    try {
      const parameters = createSearchParameters(search);
      const response = await fetch(`/api/public/search?${parameters}`, {
        signal: controller.signal,
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(
          result?.error ||
            "Hasil pencarian tidak dapat dimuat. Silakan coba lagi.",
        );
      }
      if (requestId === requestIdRef.current) {
        setProperties(Array.isArray(result?.properties) ? result.properties : []);
      }
    } catch (error) {
      if (controller.signal.aborted || error?.name === "AbortError") return;
      if (requestId === requestIdRef.current) {
        setProperties([]);
        setResultsError(
          error?.message ||
            "Hasil pencarian tidak dapat dimuat. Silakan coba lagi.",
        );
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  const replaceSearchUrl = useCallback(
    (search) => {
      const query = createSearchParameters(search).toString();
      router.replace(`/home?${query}`, { scroll: false });
    },
    [router],
  );

  const synchronizeFromUrl = useCallback(
    (parameters) => {
      const parsed = parseSearchParameters(parameters);
      filterChangePendingRef.current = false;
      filterRefreshRef.current = false;
      setIsHeroTransitioning(false);
      committedLocationRef.current =
        parsed.search?.locationLabel || parsed.locationQuery;
      setLocationQuery(parsed.locationQuery);
      setGeocoding({ query: "", status: "idle", suggestions: [] });
      setIsCompactLocationFocused(false);
      setActiveCompactOptionIndex(-1);
      setRadiusKm(parsed.radiusKm);
      setMaxPrice(parsed.maxPrice);
      setPropertyType(parsed.propertyType);
      setLocationError("");
      setIsFilterOpen(false);
      setIsLocationEditing(
        Boolean(parsed.locationQuery && !parsed.search),
      );

      if (!parsed.search) {
        requestControllerRef.current?.abort();
        setActiveSearch(null);
        setProperties([]);
        setResultsError("");
        setIsLoading(false);
        setViewState("idle");
        return;
      }

      setActiveSearch(parsed.search);
      setViewState("results");
      setProperties([]);
      setIsLoading(true);
      setResultsError("");
      fetchProperties(parsed.search);
    },
    [fetchProperties],
  );

  useEffect(() => {
    const initialSearchTimer = initialSearch.search
      ? window.setTimeout(() => fetchProperties(initialSearch.search), 0)
      : null;

    const handlePopState = () => {
      synchronizeFromUrl(new URLSearchParams(window.location.search));
    };
    const handlePageShow = (event) => {
      if (!event.persisted) return;
      synchronizeFromUrl(new URLSearchParams(window.location.search));
      readSavedScroll(scrollRestoreFrameRef);
    };

    window.addEventListener("popstate", handlePopState);
    window.addEventListener("pageshow", handlePageShow);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("pageshow", handlePageShow);
      if (initialSearchTimer !== null) {
        window.clearTimeout(initialSearchTimer);
      }
      if (scrollRestoreFrameRef.current !== null) {
        window.cancelAnimationFrame(scrollRestoreFrameRef.current);
        scrollRestoreFrameRef.current = null;
      }
      requestControllerRef.current?.abort();
    };
  }, [fetchProperties, initialSearch.search, synchronizeFromUrl]);

  useLayoutEffect(() => {
    if (initialSearch.search) readSavedScroll(scrollRestoreFrameRef);
  }, [initialSearch.search]);

  useEffect(() => {
    const query = locationQuery.trim().replace(/\s+/g, " ");
    if (!isLocationEditing || query.length < 5) return;

    const controller = new AbortController();
    const timeoutId = window.setTimeout(async () => {
      setGeocoding({ query, status: "loading", suggestions: [] });
      setLocationError("");

      try {
        const response = await fetch("/api/public/geocode", {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ q: query }),
          signal: controller.signal,
        });
        const result = await response.json();
        if (controller.signal.aborted) return;

        if (!response.ok) {
          const isServiceFailure =
            response.status === 429 ||
            (response.status >= 500 && response.status < 600);
          setGeocoding({
            query,
            status: isServiceFailure ? "service-error" : "error",
            suggestions: [],
          });
          setLocationError(
            isServiceFailure
              ? ""
              : result?.error ||
                  "Pencarian lokasi tidak dapat dilakukan. Silakan coba lagi.",
          );
          return;
        }

        const suggestions = Array.isArray(result?.suggestions)
          ? result.suggestions
          : [];
        if (suggestions.length === 0) {
          setGeocoding({ query, status: "empty", suggestions: [] });
          setLocationError(
            "Lokasi tidak ditemukan. Coba alamat yang lebih lengkap.",
          );
        } else {
          setGeocoding({ query, status: "success", suggestions });
          setLocationError("");
        }
      } catch (error) {
        if (controller.signal.aborted || error?.name === "AbortError") return;
        setGeocoding({ query, status: "service-error", suggestions: [] });
        setLocationError("");
      }
    }, 400);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [geocodingAttempt, isLocationEditing, locationQuery]);

  useGSAP(
    (context, contextSafe) => {
      let disposed = false;
      let hasPlayedIntro = false;
      const shouldAnimateHero =
        viewState === "results" && heroIntroPendingRef.current;
      if (shouldAnimateHero) heroIntroPendingRef.current = false;

      const matchMedia = gsap.matchMedia();
      const applyHeroState = contextSafe(() => {
        matchMedia.add(
          {
            reducedMotion: "(prefers-reduced-motion: reduce)",
            standardMotion: "(prefers-reduced-motion: no-preference)",
          },
          ({ conditions }) => {
            const header = headerRef.current;
            const background = heroBackgroundRef.current;
            const heroContent = heroContentRef.current;
            const heroLogo = heroLogoRef.current;
            const heroTagline = heroTaglineRef.current;
            const heroForm = heroFormRef.current;
            const compactBar = compactBarRef.current;
            const compactLogo = compactLogoRef.current;
            const compactLocation = compactLocationRef.current;
            if (
              !header ||
              !background ||
              !heroContent ||
              !heroLogo ||
              !heroTagline ||
              !heroForm ||
              !compactBar ||
              !compactLogo ||
              !compactLocation
            ) {
              return;
            }

            if (viewState === "idle") {
              gsap.set(header, { clearProps: "height" });
              gsap.set(background, { autoAlpha: 1 });
              gsap.set(heroContent, { autoAlpha: 1, scale: 1, y: 0 });
              gsap.set(compactBar, { autoAlpha: 0, scale: 1, y: -12 });
              gsap.set(compactLogo, { autoAlpha: 0, scale: 1.4 });
              gsap.set(compactLocation, { autoAlpha: 0, x: 32 });
              return;
            }

            if (!shouldAnimateHero || hasPlayedIntro) {
              setIsHeroTransitioning(false);
              gsap.set(header, { clearProps: "height" });
              gsap.set(background, { autoAlpha: 0 });
              gsap.set(heroContent, { autoAlpha: 0, scale: 0.98, y: -20 });
              gsap.set(compactBar, { autoAlpha: 1, scale: 1, y: 0 });
              gsap.set(compactLogo, { autoAlpha: 1, scale: 1 });
              gsap.set(compactLocation, { autoAlpha: 1, x: 0 });
              return;
            }

            hasPlayedIntro = true;
            if (conditions.reducedMotion) {
              setIsHeroTransitioning(false);
              gsap.set(header, { clearProps: "height" });
              gsap.set(background, { autoAlpha: 0 });
              gsap.set(heroContent, { autoAlpha: 0, scale: 0.98, y: -20 });
              gsap.set(compactBar, { autoAlpha: 1, scale: 1, y: 0 });
              gsap.set(compactLogo, { autoAlpha: 1, scale: 1 });
              gsap.set(compactLocation, { autoAlpha: 1, x: 0 });
              resultsRef.current?.scrollIntoView({
                behavior: "auto",
                block: "start",
              });
              return;
            }

            heroTimelineRef.current?.kill();
            heroTimelineRef.current = gsap.timeline({
              onComplete: () => setIsHeroTransitioning(false),
            });
            heroTimelineRef.current
              .fromTo(
                header,
                { height: "100svh" },
                {
                  height: COMPACT_HEADER_HEIGHT,
                  duration: HERO_DURATION,
                  ease: "power3.inOut",
                  clearProps: "height",
                },
                0,
              )
              .to(
                background,
                { autoAlpha: 0, duration: HERO_DURATION, ease: "power3.inOut" },
                0,
              )
              .to(
                heroContent,
                {
                  autoAlpha: 0,
                  scale: 0.98,
                  y: -20,
                  duration: HERO_DURATION,
                  ease: "power3.inOut",
                },
                0,
              )
              .fromTo(
                compactBar,
                { autoAlpha: 0, scale: 0.98, y: -12 },
                {
                  autoAlpha: 1,
                  scale: 1,
                  y: 0,
                  duration: HERO_DURATION,
                  ease: "power3.inOut",
                },
                0,
              )
              .to(
                heroLogo,
                { scale: 0.78, duration: HERO_DURATION, ease: "power3.inOut" },
                0,
              )
              .to(
                heroTagline,
                {
                  autoAlpha: 0,
                  y: -12,
                  duration: HERO_DURATION,
                  ease: "power3.inOut",
                },
                0,
              )
              .to(
                heroForm,
                {
                  autoAlpha: 0,
                  y: -16,
                  duration: HERO_DURATION,
                  ease: "power3.inOut",
                },
                0,
              )
              .fromTo(
                compactLogo,
                { autoAlpha: 0, scale: 1.4 },
                {
                  autoAlpha: 1,
                  scale: 1,
                  duration: HERO_DURATION,
                  ease: "power3.inOut",
                },
                0,
              )
              .fromTo(
                compactLocation,
                { autoAlpha: 0, x: 32 },
                {
                  autoAlpha: 1,
                  x: 0,
                  duration: HERO_DURATION,
                  ease: "power3.inOut",
                },
                0,
              )
              .addLabel("results-enter", HERO_DURATION * 0.6)
              .to(
                window,
                {
                  scrollTo: {
                    y: () => resultsRef.current,
                    offsetY: COMPACT_HEADER_HEIGHT + 12,
                  },
                  duration: 0.65,
                  ease: "power2.out",
                },
                ">",
              );
          },
        );
      });

      document.fonts.ready.then(() => {
        if (disposed) return;
        applyHeroState();
      });

      return () => {
        disposed = true;
        heroTimelineRef.current?.kill();
        heroTimelineRef.current = null;
        matchMedia.revert();
      };
    },
    {
      scope: containerRef,
      dependencies: [viewState],
      revertOnUpdate: true,
    },
  );

  useGSAP(
    (context, contextSafe) => {
      let disposed = false;
      if (viewState !== "results" || isLoading || properties.length === 0) {
        return;
      }

      const animateCards = contextSafe(() => {
        const cards = cardsRef.current?.querySelectorAll("[data-search-card]");
        if (!cards?.length) return;

        const isFilterRefresh = filterRefreshRef.current;
        filterRefreshRef.current = false;
        const heroTimeline = heroTimelineRef.current;
        const resultEnterAt = HERO_DURATION * 0.6;
        const delay =
          heroIntroPendingRef.current || !heroTimeline?.isActive()
            ? 0
            : Math.max(0, resultEnterAt - heroTimeline.time());

        gsap.set(cards, { autoAlpha: 0, y: 24 });
        cardsTimelineRef.current?.kill();
        cardsTimelineRef.current = gsap.timeline({ delay });
        cardsTimelineRef.current.to(cards, {
          autoAlpha: 1,
          y: 0,
          duration: isFilterRefresh ? 0.3 : 0.45,
          stagger: isFilterRefresh ? 0.04 : 0.08,
          ease: "power2.out",
          onComplete: () =>
            gsap.set(cards, {
              clearProps: "opacity,visibility,transform",
            }),
        });
      });

      document.fonts.ready.then(() => {
        if (!disposed) animateCards();
      });

      return () => {
        disposed = true;
        cardsTimelineRef.current?.kill();
        cardsTimelineRef.current = null;
      };
    },
    {
      scope: containerRef,
      dependencies: [properties, isLoading, viewState],
      revertOnUpdate: true,
    },
  );

  useGSAP(
    () => {
      const panel = filterPanelRef.current;
      const backdrop = backdropRef.current;
      if (!panel || !backdrop) return;

      const wasOpen = filterWasOpenRef.current;
      filterWasOpenRef.current = isFilterOpen;
      const matchMedia = gsap.matchMedia();
      const clearPanelPosition = () => {
        gsap.set(panel, {
          clearProps:
            "left,right,top,bottom,width,maxHeight,x,y,scale,transform",
        });
      };
      const updatePanelPosition = () => {
        clearPanelPosition();
        if (!window.matchMedia(FILTER_DESKTOP_QUERY).matches) return;

        const trigger =
          viewState === "results"
            ? filterButtonRef.current
            : heroFilterButtonRef.current;
        const triggerRect = trigger?.getBoundingClientRect();
        const viewportWidth = window.innerWidth;
        const viewportHeight = window.innerHeight;
        const panelWidth = Math.min(
          FILTER_PANEL_WIDTH,
          viewportWidth - FILTER_VIEWPORT_MARGIN * 2,
        );
        const maxNaturalHeight = Math.max(
          1,
          viewportHeight - FILTER_VIEWPORT_MARGIN * 2,
        );
        const naturalHeight = Math.min(
          panel.scrollHeight || maxNaturalHeight,
          maxNaturalHeight,
        );
        const preferredTop = triggerRect
          ? triggerRect.bottom + 8
          : FILTER_VIEWPORT_MARGIN;
        const availableBelow = Math.max(
          1,
          viewportHeight -
            preferredTop -
            FILTER_VIEWPORT_MARGIN,
        );
        const availableAbove = triggerRect
          ? Math.max(
              0,
              triggerRect.top -
                8 -
                FILTER_VIEWPORT_MARGIN,
            )
          : 0;
        const openAbove =
          Boolean(triggerRect) &&
          availableBelow < Math.min(naturalHeight, 320) &&
          availableAbove > availableBelow;
        const panelHeight = openAbove
          ? Math.min(naturalHeight, availableAbove)
          : Math.min(naturalHeight, availableBelow);
        const top = openAbove
          ? triggerRect.top - 8 - panelHeight
          : preferredTop;
        const maxLeft = Math.max(
          FILTER_VIEWPORT_MARGIN,
          viewportWidth - panelWidth - FILTER_VIEWPORT_MARGIN,
        );
        const preferredLeft = triggerRect
          ? triggerRect.right - panelWidth
          : maxLeft;
        const left = Math.max(
          FILTER_VIEWPORT_MARGIN,
          Math.min(preferredLeft, maxLeft),
        );

        gsap.set(panel, {
          left,
          top,
          width: panelWidth,
          maxHeight: panelHeight,
        });
      };
      const handleViewportResize = () => {
        if (!isFilterOpen) return;

        filterTimelineRef.current?.kill();
        filterTimelineRef.current = null;
        gsap.set(panel, {
          display: "block",
          height: "auto",
          autoAlpha: 1,
          scale: 1,
          y: 0,
        });
        updatePanelPosition();
        const isMobile = window.matchMedia(FILTER_MOBILE_QUERY).matches;
        gsap.set(backdrop, {
          display: isMobile ? "block" : "none",
          autoAlpha: isMobile ? 1 : 0,
        });
      };
      window.addEventListener("resize", handleViewportResize);

      matchMedia.add(
        {
          mobile: FILTER_MOBILE_QUERY,
          desktop: FILTER_DESKTOP_QUERY,
          reducedMotion: "(prefers-reduced-motion: reduce)",
        },
        ({ conditions }) => {
          filterTimelineRef.current?.kill();
          filterTimelineRef.current = null;

          if (!isFilterOpen && !wasOpen) {
            gsap.set(panel, {
              display: "none",
              height: "auto",
              autoAlpha: 0,
              scale: 1,
              y: 0,
            });
            gsap.set(backdrop, { display: "none", autoAlpha: 0 });
            clearPanelPosition();
            return;
          }

          gsap.set(panel, { display: "block", height: "auto", scale: 1 });
          updatePanelPosition();

          if (isFilterOpen) {
            if (conditions.reducedMotion) {
              gsap.set(panel, {
                height: "auto",
                autoAlpha: 1,
                scale: 1,
                y: 0,
              });
              gsap.set(backdrop, {
                display: conditions.mobile ? "block" : "none",
                autoAlpha: conditions.mobile ? 1 : 0,
              });
              return;
            }

            filterTimelineRef.current = gsap.timeline();
            if (conditions.mobile) {
              gsap.set(backdrop, { display: "block" });
              filterTimelineRef.current
                .fromTo(
                  backdrop,
                  { autoAlpha: 0 },
                  { autoAlpha: 1, duration: 0.25, ease: "power2.out" },
                )
                .fromTo(
                  panel,
                  { y: "100%", autoAlpha: 0 },
                  {
                    y: 0,
                    autoAlpha: 1,
                    scale: 1,
                    duration: 0.4,
                    ease: "power3.out",
                  },
                  0,
                );
            } else {
              filterTimelineRef.current.fromTo(
                panel,
                { autoAlpha: 0, scale: 0.96, y: -8 },
                {
                  autoAlpha: 1,
                  scale: 1,
                  y: 0,
                  duration: 0.28,
                  ease: "power2.out",
                },
              );
            }
            return;
          }

          if (conditions.reducedMotion) {
            gsap.set(panel, {
              display: "none",
              height: "auto",
              autoAlpha: 0,
              scale: 1,
              y: 0,
            });
            gsap.set(backdrop, { display: "none", autoAlpha: 0 });
            clearPanelPosition();
            return;
          }

          gsap.set(panel, {
            display: "block",
            height: "auto",
            autoAlpha: 1,
            scale: 1,
            y: 0,
          });
          filterTimelineRef.current = gsap.timeline({
            onComplete: () => {
              gsap.set(panel, {
                display: "none",
                height: "auto",
                autoAlpha: 0,
                scale: 1,
                y: 0,
              });
              gsap.set(backdrop, { display: "none", autoAlpha: 0 });
              clearPanelPosition();
            },
          });
          if (conditions.mobile) {
            gsap.set(backdrop, { display: "block", autoAlpha: 1 });
            filterTimelineRef.current
              .to(backdrop, {
                autoAlpha: 0,
                duration: 0.2,
                ease: "power2.in",
              })
              .to(
                panel,
                {
                  y: "100%",
                  autoAlpha: 0,
                  duration: 0.35,
                  ease: "power2.in",
                },
                0,
              );
          } else {
            filterTimelineRef.current.to(panel, {
              autoAlpha: 0,
              scale: 0.96,
              y: -8,
              duration: 0.22,
              ease: "power2.in",
            });
          }
        },
      );

      return () => {
        matchMedia.revert();
        filterTimelineRef.current?.kill();
        window.removeEventListener("resize", handleViewportResize);
      };
    },
    {
      scope: containerRef,
      dependencies: [isFilterOpen, viewState],
      revertOnUpdate: true,
    },
  );

  useLayoutEffect(() => {
    if (!isFilterOpen) return;

    const body = document.body;
    const documentElement = document.documentElement;
    const scrollY = window.scrollY;
    const previousBodyStyles = {
      overflow: body.style.overflow,
      overscrollBehavior: body.style.overscrollBehavior,
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
    };
    const previousRootOverscroll = documentElement.style.overscrollBehavior;

    body.style.overflow = "hidden";
    body.style.overscrollBehavior = "none";
    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.left = "0";
    body.style.right = "0";
    body.style.width = "100%";
    documentElement.style.overscrollBehavior = "none";

    return () => {
      Object.assign(body.style, previousBodyStyles);
      documentElement.style.overscrollBehavior = previousRootOverscroll;
      window.scrollTo(0, scrollY);
    };
  }, [isFilterOpen]);

  useEffect(() => {
    if (isFilterOpen) {
      filterFocusWasOpenRef.current = true;
      const frame = window.requestAnimationFrame(() => {
        filterPanelRef.current?.focus({ preventScroll: true });
      });
      return () => window.cancelAnimationFrame(frame);
    }

    if (filterFocusWasOpenRef.current) {
      filterFocusWasOpenRef.current = false;
      const filterTrigger =
        viewState === "results"
          ? filterButtonRef.current
          : heroFilterButtonRef.current;
      filterTrigger?.focus({ preventScroll: true });
    }
  }, [isFilterOpen, viewState]);

  useEffect(() => {
    if (!isFilterOpen) return;

    function handleOutsidePointerDown(event) {
      if (
        filterPanelRef.current?.contains(event.target) ||
        filterButtonRef.current?.contains(event.target) ||
        heroFilterButtonRef.current?.contains(event.target)
      ) {
        return;
      }
      setIsFilterOpen(false);
    }

    function handleFilterKeyDown(event) {
      if (event.key === "Escape") setIsFilterOpen(false);
    }

    document.addEventListener("pointerdown", handleOutsidePointerDown);
    document.addEventListener("keydown", handleFilterKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointerDown);
      document.removeEventListener("keydown", handleFilterKeyDown);
    };
  }, [isFilterOpen]);

  useEffect(() => {
    if (
      !filterChangePendingRef.current ||
      viewState !== "results" ||
      !activeSearch
    ) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      filterChangePendingRef.current = false;
      filterRefreshRef.current = true;
      const nextSearch = {
        ...activeSearch,
        radiusKm,
        maxPrice,
        propertyType,
      };
      setActiveSearch(nextSearch);
      setProperties([]);
      setIsLoading(true);
      setResultsError("");
      replaceSearchUrl(nextSearch);
      fetchProperties(nextSearch);
    }, 400);

    return () => window.clearTimeout(timeoutId);
  }, [
    activeSearch,
    fetchProperties,
    maxPrice,
    propertyType,
    radiusKm,
    replaceSearchUrl,
    viewState,
  ]);

  function startSearch(search) {
    const shouldAnimate = viewState === "idle";
    heroIntroPendingRef.current = shouldAnimate;
    filterChangePendingRef.current = false;
    filterRefreshRef.current = false;
    setIsHeroTransitioning(shouldAnimate);
    committedLocationRef.current = search.locationLabel;
    compactLocationInputRef.current?.blur();
    setIsCompactLocationFocused(false);
    setActiveCompactOptionIndex(-1);
    setIsLocationEditing(false);
    setGeocoding({ query: "", status: "idle", suggestions: [] });
    setLocationError("");
    setResultsError("");
    setLocationQuery(search.locationLabel);
    setActiveSearch(search);
    setProperties([]);
    setIsLoading(true);
    setIsFilterOpen(false);
    setViewState("results");
    replaceSearchUrl(search);
    fetchProperties(search);
  }

  function selectSuggestion(suggestion) {
    const search = {
      latitude: suggestion.latitude,
      longitude: suggestion.longitude,
      radiusKm,
      maxPrice,
      propertyType,
      locationLabel: suggestion.formatted,
    };
    setIsLocationEditing(false);
    setGeocoding({ query: "", status: "idle", suggestions: [] });
    startSearch(search);
  }

  function handlePointerDownAction(event, action) {
    event.preventDefault();
    action();
  }

  function handleKeyboardActionClick(event, action) {
    if (event.detail === 0) action();
  }

  function retryLocationGeocoding() {
    setLocationError("");
    setIsLocationEditing(true);
    setGeocodingAttempt((attempt) => attempt + 1);
  }

  function handleAddressSearch(event) {
    event.preventDefault();
    const address = locationQuery.trim().replace(/\s+/g, " ");
    if (address.length < 5) {
      setLocationError("Masukkan alamat atau nama tempat minimal 5 karakter.");
      return;
    }

    const hasCurrentQuery = geocoding.query === address;
    if (hasCurrentQuery && geocoding.status === "service-error") return;
    if (hasCurrentQuery && geocoding.status === "loading") {
      setLocationError("Tunggu saran lokasi muncul, lalu pilih lokasi yang sesuai.");
      return;
    }
    if (hasCurrentQuery && geocoding.status === "empty") {
      setLocationError("Lokasi tidak ditemukan. Coba alamat yang lebih lengkap.");
      return;
    }

    const hasCurrentSuggestions =
      geocoding.query === address && geocoding.suggestions.length > 0;
    if (hasCurrentSuggestions && geocoding.suggestions.length === 1) {
      selectSuggestion(geocoding.suggestions[0]);
      return;
    }

    setLocationError(
      hasCurrentSuggestions
        ? "Pilih lokasi yang sesuai dari daftar saran."
        : "Tunggu saran lokasi muncul, lalu pilih lokasi yang sesuai.",
    );
  }

  function handleLocationChange(event) {
    setIsLocationEditing(true);
    setLocationQuery(event.target.value);
    setActiveCompactOptionIndex(-1);
    setGeocoding({ query: "", status: "idle", suggestions: [] });
    setLocationError("");
  }

  function handleLocationBlur(event) {
    if (
      event.relatedTarget instanceof Node &&
      event.currentTarget.contains(event.relatedTarget)
    ) {
      return;
    }

    if (event.relatedTarget?.closest?.("[data-preserve-location-query]")) {
      return;
    }

    setLocationQuery(committedLocationRef.current);
    setIsLocationEditing(false);
    setGeocoding({ query: "", status: "idle", suggestions: [] });
    setLocationError("");
  }

  function handleCompactLocationBlur(event) {
    if (
      event.relatedTarget instanceof Node &&
      event.currentTarget.contains(event.relatedTarget)
    ) {
      return;
    }

    closeCompactLocation();
  }

  const closeCompactLocation = useCallback(() => {
    setIsCompactLocationFocused(false);
    setActiveCompactOptionIndex(-1);
    setLocationQuery(committedLocationRef.current);
    setIsLocationEditing(false);
    setGeocoding({ query: "", status: "idle", suggestions: [] });
    setLocationError("");
  }, []);

  function handleCompactLocationKeyDown(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeCompactLocation();
      compactLocationInputRef.current?.blur();
      return;
    }

    const normalizedQuery = locationQuery.trim().replace(/\s+/g, " ");
    const suggestions =
      geocoding.query === normalizedQuery ? geocoding.suggestions : [];
    const optionCount = suggestions.length + 1;

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActiveCompactOptionIndex((current) => {
        if (event.key === "ArrowDown") {
          return (current + 1) % optionCount;
        }
        return current <= 0 ? optionCount - 1 : current - 1;
      });
      return;
    }

    if (event.key !== "Enter") return;
    event.preventDefault();
    if (activeCompactOptionIndex === 0) {
      if (!isLocating) handleNearbySearch();
      return;
    }

    const suggestionIndex =
      activeCompactOptionIndex > 0 ? activeCompactOptionIndex - 1 : 0;
    if (suggestions[suggestionIndex]) {
      selectSuggestion(suggestions[suggestionIndex]);
    } else if (
      geocoding.query === normalizedQuery &&
      geocoding.status === "service-error"
    ) {
      setLocationError("");
    } else if (
      geocoding.query === normalizedQuery &&
      geocoding.status === "loading"
    ) {
      setLocationError("Tunggu saran lokasi muncul, lalu pilih lokasi yang sesuai.");
    } else if (
      geocoding.query === normalizedQuery &&
      geocoding.status === "empty"
    ) {
      setLocationError("Lokasi tidak ditemukan. Coba alamat yang lebih lengkap.");
    } else {
      setLocationError("Pilih lokasi dari daftar.");
    }
  }

  function clearCompactLocation() {
    setIsLocationEditing(true);
    setLocationQuery("");
    setActiveCompactOptionIndex(-1);
    setGeocoding({ query: "", status: "idle", suggestions: [] });
    setLocationError("");
  }

  function handleNearbySearch() {
    if (!navigator.geolocation) {
      setLocationError(
        "Browser ini tidak mendukung pencarian lokasi. Cari berdasarkan alamat.",
      );
      return;
    }

    setIsLocating(true);
    setLocationError("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setIsLocating(false);
        startSearch({
          latitude: coords.latitude,
          longitude: coords.longitude,
          radiusKm,
          maxPrice,
          propertyType,
          locationLabel: "Lokasi saya",
        });
      },
      () => {
        setIsLocating(false);
        setLocationError(
          "Lokasi tidak dapat diakses. Izinkan akses lokasi atau cari berdasarkan alamat.",
        );
      },
      { enableHighAccuracy: false, maximumAge: 60_000, timeout: 10_000 },
    );
  }

  useEffect(() => {
    if (!isCompactLocationFocused) return;

    function handleOutsidePointerDown(event) {
      if (compactLocationRef.current?.contains(event.target)) return;
      closeCompactLocation();
    }

    document.addEventListener("pointerdown", handleOutsidePointerDown);
    return () =>
      document.removeEventListener("pointerdown", handleOutsidePointerDown);
  }, [closeCompactLocation, isCompactLocationFocused]);

  function markFilterChanged(update) {
    if (viewState === "results" && activeSearch) {
      filterChangePendingRef.current = true;
    }
    update();
  }

  function renderLocationEditor(id) {
    const normalizedQuery = locationQuery.trim().replace(/\s+/g, " ");
    const hasCurrentQuery = geocoding.query === normalizedQuery;
    const suggestionsVisible =
      hasCurrentQuery && geocoding.suggestions.length > 0;

    return (
      <div onBlur={handleLocationBlur}>
        <label className="sr-only" htmlFor={id}>
          Alamat atau lokasi tujuan
        </label>
        <input
          autoComplete="street-address"
          className="h-13 w-full rounded-lg border-2 border-white/20 bg-white/20 p-5 text-lg text-white placeholder:text-white"
          id={id}
          maxLength={300}
          onChange={handleLocationChange}
          placeholder="Alamat, kampus, atau tempat tujuan"
          value={locationQuery}
        />
        {isLocationEditing &&
          hasCurrentQuery &&
          geocoding.status === "loading" && (
            <p className="mt-3 text-center text-sm text-white" role="status">
              Mencari lokasi…
            </p>
          )}
        {isLocationEditing &&
          hasCurrentQuery &&
          geocoding.status === "service-error" && (
            <div
              className="mt-3 flex flex-col items-center gap-2 text-sm text-white"
              role="alert"
            >
              <p>{LOCATION_SERVICE_ERROR}</p>
              <button
                className="min-h-11 touch-manipulation rounded-lg border border-white/60 px-4 font-medium hover:bg-white/10"
                onClick={(event) =>
                  handleKeyboardActionClick(event, retryLocationGeocoding)
                }
                onPointerDown={(event) =>
                  handlePointerDownAction(event, retryLocationGeocoding)
                }
                type="button"
              >
                Coba lagi
              </button>
            </div>
          )}
        {suggestionsVisible && (
          <ul aria-label="Saran lokasi" className="mt-3 grid gap-2">
            {geocoding.suggestions.map((suggestion) => (
              <li key={`${suggestion.latitude},${suggestion.longitude}`}>
                <button
                  className="w-full touch-manipulation rounded-lg bg-white/95 p-3 text-left text-sm text-gray-900 shadow-sm hover:bg-white"
                  data-preserve-location-query
                  onClick={(event) =>
                    handleKeyboardActionClick(event, () =>
                      selectSuggestion(suggestion),
                    )
                  }
                  onPointerDown={(event) =>
                    handlePointerDownAction(event, () =>
                      selectSuggestion(suggestion),
                    )
                  }
                  type="button"
                >
                  {suggestion.formatted}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  const returnTo = activeSearch
    ? `/home?${createSearchParameters(activeSearch).toString()}`
    : "/home";
  const activeFilterCount = [
    radiusKm !== DEFAULT_RADIUS_KM,
    maxPrice !== DEFAULT_MAX_PRICE,
    propertyType !== null,
  ].filter(Boolean).length;
  const normalizedLocationQuery = locationQuery.trim().replace(/\s+/g, " ");
  const compactSuggestions =
    geocoding.query === normalizedLocationQuery ? geocoding.suggestions : [];
  const compactActiveOptionId =
    activeCompactOptionIndex < 0
      ? undefined
      : `compact-location-option-${activeCompactOptionIndex}`;
  return (
    <main
      className="relative min-h-screen bg-[#f7f6f2] text-stone-900"
      ref={containerRef}
    >
      <header
        className={`${
          viewState === "results"
            ? "sticky top-0 z-40 h-[72px] bg-[#f7f6f2]"
            : "relative h-screen"
        }`}
        ref={headerRef}
        style={{ height: isHeroTransitioning ? "100svh" : undefined }}
      >
        <div
          className="absolute inset-0 z-0"
          ref={heroBackgroundRef}
        >
          <Image
            alt=""
            aria-hidden="true"
            className="object-cover"
            fill
            priority
            sizes="100vw"
            src="/bg.png"
          />
        </div>

        <div
          className={`absolute inset-0 z-10 overflow-y-auto pt-10 text-white ${
            hasInitialResults ? "invisible" : ""
          }`}
          ref={heroContentRef}
        >
          <div className="grid justify-center text-center font-display">
            <h1
              className="flex shrink-0 justify-center text-5xl font-display"
              ref={heroLogoRef}
            >
              HUNIYA
            </h1>
            <div className="pt-10" ref={heroTaglineRef}>
              <p className="text-2xl">Find Your Home</p>
              <p className="text-2xl">A place that feels like home.</p>
            </div>
          </div>

          <div className="mx-auto mt-8 w-full px-5 font-display">
            <form
              className="mx-auto grid w-full max-w-sm gap-3"
              onSubmit={handleAddressSearch}
              ref={heroFormRef}
            >
              {renderLocationEditor("hero-search-location")}
            </form>

            {locationError && viewState === "idle" && (
              <p
                className="mx-auto mt-2 max-w-sm text-center text-sm text-white"
                role="alert"
              >
                {locationError}
              </p>
            )}

            <button
              className="mx-auto mt-3 block rounded-lg border border-white/60 px-4 py-2 text-sm text-white disabled:opacity-60"
              disabled={isLocating}
              onClick={handleNearbySearch}
              type="button"
            >
              {isLocating ? "Mencari lokasi..." : "Gunakan lokasi saya"}
            </button>

            <button
              aria-controls="home-filter-panel"
              aria-expanded={isFilterOpen}
              className="mx-auto flex cursor-pointer gap-2 pl-3 pt-5 text-2xl text-white"
              onClick={() => setIsFilterOpen((open) => !open)}
              ref={heroFilterButtonRef}
              type="button"
            >
              Filter
              <Image
                alt=""
                aria-hidden="true"
                className="h-6 w-6"
                height={24}
                src={isFilterOpen ? "/up.svg" : "/down.svg"}
                width={24}
              />
            </button>
          </div>
        </div>

        <div
          className={`absolute inset-0 z-20 ${
            hasInitialResults ? "visible" : "invisible"
          }`}
          ref={compactBarRef}
        >
          <div className="mx-auto flex h-full max-w-5xl items-center gap-2 px-3 sm:gap-4 sm:px-6">
            <span
              className="shrink-0 font-display text-xl tracking-tight sm:text-2xl"
              ref={compactLogoRef}
            >
              HUNIYA
            </span>
            <div className="min-w-0 flex-1" ref={compactLocationRef}>
              <div className="relative" onBlur={handleCompactLocationBlur}>
                <div className="flex items-center rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 shadow-sm sm:px-4">
                  <input
                    aria-activedescendant={compactActiveOptionId}
                    aria-autocomplete="list"
                    aria-controls="compact-location-suggestions"
                    aria-expanded={isCompactLocationFocused}
                    aria-haspopup="listbox"
                    aria-label="Lokasi pencarian"
                    autoComplete="off"
                    className="block min-w-0 flex-1 truncate bg-transparent py-0.5 text-base font-medium leading-5 outline-none placeholder:font-normal placeholder:text-stone-400"
                    maxLength={300}
                    onChange={handleLocationChange}
                    onClick={(event) => event.currentTarget.select()}
                    onFocus={() => {
                      setIsCompactLocationFocused(true);
                      setActiveCompactOptionIndex(-1);
                    }}
                    onKeyDown={handleCompactLocationKeyDown}
                    placeholder="Alamat, kampus, atau tempat tujuan"
                    ref={compactLocationInputRef}
                    role="combobox"
                    value={locationQuery}
                  />
                  {locationQuery && (
                    <button
                      aria-label="Hapus lokasi"
                      className="ml-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-lg leading-none text-stone-500 hover:bg-stone-100"
                      onClick={clearCompactLocation}
                      onMouseDown={(event) => event.preventDefault()}
                      type="button"
                    >
                      <span aria-hidden="true">×</span>
                    </button>
                  )}
                </div>
                {isCompactLocationFocused && (
                  <div className="absolute left-0 right-0 top-full z-[60] mt-1 max-h-64 overflow-y-auto rounded-xl border border-stone-200 bg-white p-1.5 text-stone-900 shadow-lg">
                    <div
                      aria-label="Saran lokasi"
                      id="compact-location-suggestions"
                      role="listbox"
                    >
                      <button
                        aria-selected={activeCompactOptionIndex === 0}
                        className={`w-full touch-manipulation rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                          activeCompactOptionIndex === 0
                            ? "bg-stone-100"
                            : "hover:bg-stone-50"
                        }`}
                        id="compact-location-option-0"
                        onClick={(event) =>
                          handleKeyboardActionClick(event, handleNearbySearch)
                        }
                        onPointerDown={(event) =>
                          handlePointerDownAction(event, handleNearbySearch)
                        }
                        role="option"
                        type="button"
                      >
                        {isLocating
                          ? "Mencari lokasi..."
                          : "Gunakan lokasi saya"}
                      </button>
                      {compactSuggestions.map((suggestion, index) => {
                        const optionIndex = index + 1;
                        return (
                          <button
                            aria-selected={
                              activeCompactOptionIndex === optionIndex
                            }
                            className={`block w-full touch-manipulation rounded-lg px-3 py-2.5 text-left text-sm ${
                              activeCompactOptionIndex === optionIndex
                                ? "bg-stone-100"
                                : "hover:bg-stone-50"
                            }`}
                            id={`compact-location-option-${optionIndex}`}
                            key={`${suggestion.latitude},${suggestion.longitude}`}
                            onClick={(event) =>
                              handleKeyboardActionClick(event, () =>
                                selectSuggestion(suggestion),
                              )
                            }
                            onPointerDown={(event) =>
                              handlePointerDownAction(event, () =>
                                selectSuggestion(suggestion),
                              )
                            }
                            role="option"
                            type="button"
                          >
                            {suggestion.formatted}
                          </button>
                        );
                      })}
                    </div>
                    {isLocationEditing &&
                      geocoding.query === normalizedLocationQuery &&
                      geocoding.status === "loading" && (
                        <p
                          className="px-3 py-2 text-xs text-stone-500"
                          role="status"
                        >
                          Mencari lokasi…
                        </p>
                      )}
                    {isLocationEditing &&
                      geocoding.query === normalizedLocationQuery &&
                      geocoding.status === "service-error" && (
                        <div
                          className="flex flex-col items-start gap-2 px-3 py-2 text-sm text-rose-700"
                          role="alert"
                        >
                          <p>{LOCATION_SERVICE_ERROR}</p>
                          <button
                            className="min-h-11 touch-manipulation rounded-lg border border-stone-300 px-3 font-medium text-stone-800 hover:bg-stone-50"
                            onClick={(event) =>
                              handleKeyboardActionClick(
                                event,
                                retryLocationGeocoding,
                              )
                            }
                            onPointerDown={(event) =>
                              handlePointerDownAction(
                                event,
                                retryLocationGeocoding,
                              )
                            }
                            type="button"
                          >
                            Coba lagi
                          </button>
                        </div>
                      )}
                    {locationError && (
                      <p
                        className="px-3 py-2 text-xs text-rose-700"
                        role="status"
                      >
                        {locationError}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
            <button
              aria-controls="home-filter-panel"
              aria-expanded={isFilterOpen}
              aria-label={
                activeFilterCount
                  ? `Filter, ${activeFilterCount} filter aktif`
                  : "Filter"
              }
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-full border border-stone-300 bg-white px-2.5 text-sm font-medium text-stone-800 shadow-sm hover:bg-stone-50 sm:px-3"
              onClick={() => setIsFilterOpen((open) => !open)}
              ref={filterButtonRef}
              type="button"
            >
              <AdminIcon className="h-5 w-5" name="filter" />
              <span className="hidden sm:inline">Filter</span>
              {activeFilterCount > 0 && (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-stone-900 px-1 text-[10px] leading-none text-white">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {viewState === "results" && activeSearch && (
        <section
          aria-live="polite"
          className="mx-auto w-full max-w-[512px] scroll-mt-[84px] px-4 pb-8 pt-4"
          id="search-results"
          ref={resultsRef}
        >
          <div className="mb-5">
            <h2 className="text-xl font-semibold">
              Kos di sekitar {activeSearch.locationLabel}
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              Radius {radiusKm} km · Maksimal {formatPrice(maxPrice)} per bulan
              {propertyType
                ? ` · ${getPropertyTypeLabel(propertyType)}`
                : ""}
            </p>
          </div>

          {resultsError && (
            <p
              className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
              role="alert"
            >
              {resultsError}
            </p>
          )}

          {isLoading ? (
            <SearchSkeleton />
          ) : properties.length === 0 && !resultsError ? (
            <div className="rounded-xl border border-stone-200 bg-white p-5 text-sm text-stone-700">
              <p>
                Belum ada kos Published dengan lokasi dan harga yang sesuai di
                radius ini.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  className="rounded-full border border-stone-300 px-3 py-2 text-xs font-medium hover:bg-stone-50 disabled:opacity-50"
                  disabled={radiusKm >= MAX_RADIUS_KM}
                  onClick={() =>
                    markFilterChanged(() =>
                      setRadiusKm((value) =>
                        Math.min(MAX_RADIUS_KM, value + 5),
                      ),
                    )
                  }
                  type="button"
                >
                  Perbesar radius
                </button>
                <button
                  className="rounded-full border border-stone-300 px-3 py-2 text-xs font-medium hover:bg-stone-50 disabled:opacity-50"
                  disabled={maxPrice >= MAX_PRICE}
                  onClick={() =>
                    markFilterChanged(() =>
                      setMaxPrice((value) =>
                        Math.min(MAX_PRICE, value + 1_000_000),
                      ),
                    )
                  }
                  type="button"
                >
                  Naikkan harga
                </button>
              </div>
            </div>
          ) : (
            <>
              <p className="mb-3 text-sm text-stone-600">
                Ditemukan {properties.length} kos terdekat.
              </p>
              <p className="mb-3 flex items-center gap-2 text-xs text-stone-500">
                <AdminIcon className="h-4 w-4" name="arrow" />
                Geser kartu ke kanan untuk chat via WhatsApp
              </p>
              <ul className="flex flex-col gap-4" ref={cardsRef}>
                {properties.map((property, index) => (
                  <SearchResultCard
                    formattedPrice={formatPrice(property.startingPrice)}
                    initialPeek={index === 0}
                    key={property.id}
                    property={property}
                    returnTo={returnTo}
                  />
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      <button
        aria-label="Tutup filter"
        className="fixed inset-0 z-[60] bg-black/20"
        onClick={() => setIsFilterOpen(false)}
        ref={backdropRef}
        style={{ display: "none" }}
        tabIndex={-1}
        type="button"
      />

      <div
        aria-labelledby="home-filter-title"
        className="fixed bottom-0 left-0 right-0 z-[70] box-border min-w-0 w-full max-w-none max-h-[calc(100vh-96px)] overflow-y-auto overscroll-y-contain rounded-t-3xl border border-white/30 bg-stone-900/90 px-3 pt-5 pb-[calc(1rem+env(safe-area-inset-bottom))] text-white shadow-2xl backdrop-blur-xl backdrop-saturate-150 supports-[height:100dvh]:max-h-[calc(100dvh-96px)] supports-[not(backdrop-filter:blur(1px))]:bg-stone-900/95 sm:bottom-auto sm:left-auto sm:right-auto sm:w-[min(26rem,calc(100vw-24px))] sm:max-w-[calc(100vw-24px)] sm:max-h-[calc(100dvh-24px)] sm:rounded-2xl sm:p-5"
        id="home-filter-panel"
        ref={filterPanelRef}
        role={viewState === "results" ? "dialog" : undefined}
        style={{
          boxSizing: "border-box",
          display: "none",
          boxShadow:
            "inset 0 1px 0 rgb(255 255 255 / 35%), 0 20px 60px rgb(0 0 0 / 22%)",
          WebkitBackdropFilter: "blur(24px) saturate(160%)",
          backdropFilter: "blur(24px) saturate(160%)",
        }}
        tabIndex={viewState === "results" ? -1 : undefined}
      >
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold" id="home-filter-title">
            Filter pencarian
          </h2>
          <div className="flex items-center gap-2">
            <button
              className="min-h-11 rounded-full border border-white/60 px-3 py-1 text-sm"
              onClick={() =>
                markFilterChanged(() => {
                  setRadiusKm(DEFAULT_RADIUS_KM);
                  setMaxPrice(DEFAULT_MAX_PRICE);
                  setPropertyType(null);
                })
              }
              type="button"
            >
              Reset
            </button>
            <button
              className="min-h-11 rounded-full border border-white/60 px-3 py-1 text-sm"
              onClick={() => setIsFilterOpen(false)}
              type="button"
            >
              Tutup
            </button>
          </div>
        </div>

        <div className="mt-5">
          <Filter
            distanceKm={radiusKm}
            maxCost={maxPrice}
            onDistanceChange={(value) =>
              markFilterChanged(() => setRadiusKm(value))
            }
            onMaxCostChange={(value) =>
              markFilterChanged(() => setMaxPrice(value))
            }
            onPropertyTypeChange={(value) =>
              markFilterChanged(() => setPropertyType(value))
            }
            propertyType={propertyType}
          />
        </div>
        <button
          className="mt-6 min-h-11 w-full rounded-xl bg-white px-4 py-2 text-sm font-semibold text-stone-900"
          onClick={() => setIsFilterOpen(false)}
          type="button"
        >
          {viewState === "results"
            ? isLoading
              ? "Memuat kos..."
              : `Tampilkan ${properties.length} kos`
            : "Terapkan filter"}
        </button>
      </div>
    </main>
  );
}
