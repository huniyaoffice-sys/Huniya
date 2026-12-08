"use client";

import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

export default function GsapLifecycle() {
  useEffect(() => {
    let restoreFrame = null;

    const handlePageShow = () => {
      if (restoreFrame !== null) {
        window.cancelAnimationFrame(restoreFrame);
      }
      restoreFrame = window.requestAnimationFrame(() => {
        restoreFrame = null;
        ScrollTrigger.refresh(true);
      });
    };

    window.addEventListener("pageshow", handlePageShow);
    return () => {
      window.removeEventListener("pageshow", handlePageShow);
      if (restoreFrame !== null) {
        window.cancelAnimationFrame(restoreFrame);
      }
      ScrollTrigger.getAll().forEach((trigger) => trigger.kill());
    };
  }, []);

  return null;
}
