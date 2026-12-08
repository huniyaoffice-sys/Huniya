"use client";

import { useLayoutEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import gsap from "gsap";

function Page() {
  const router = useRouter();
  const rootRef = useRef(null);
  const animationRef = useRef(null);
  const groupRef = useRef(null);
  const titleRef = useRef(null);
  const taglineRef = useRef(null);
  const buttonRef = useRef(null);
  const buttonContainerRef = useRef(null);
  const introTimelineRef = useRef(null);
  const navigationTimelineRef = useRef(null);
  const isIntroReadyRef = useRef(false);
  const isNavigatingRef = useRef(false);

  useLayoutEffect(() => {
    const group = groupRef.current;
    const title = titleRef.current;
    const tagline = taglineRef.current;
    if (!group || !title || !tagline) return;

    const playIntro = () => {
      const context = animationRef.current;
      if (!context) return;

      introTimelineRef.current?.kill();
      context.add(() => {
        const titleWidth = title.getBoundingClientRect().width;
        const groupWidth = group.getBoundingClientRect().width;
        const startX = -titleWidth / 2;
        const endX = -groupWidth / 2;

        gsap.set(tagline, {
          x: -25,
          opacity: 1,
          clipPath: "inset(0 100% 0 0)",
        });
        gsap.set(group, { x: startX, visibility: "visible" });

        introTimelineRef.current = gsap.timeline();
        introTimelineRef.current.to(group, {
          x: endX,
          duration: 0.9,
          ease: "power3.inOut",
        });
        introTimelineRef.current.to(tagline, {
          x: 0,
          clipPath: "inset(0 0% 0 0)",
          duration: 0.7,
          ease: "power2.out",
        });
      });
    };

    const context = gsap.context(() => {}, rootRef.current);
    animationRef.current = context;
    let isDisposed = false;

    const resetNavigationState = () => {
      navigationTimelineRef.current?.kill();
      navigationTimelineRef.current = null;
      isNavigatingRef.current = false;
      if (buttonRef.current) {
        gsap.set(buttonRef.current, {
          clearProps: "pointerEvents,visibility,transform",
          pointerEvents: "auto",
          visibility: "visible",
        });
      }
      if (buttonContainerRef.current) {
        gsap.set(buttonContainerRef.current, {
          clearProps: "pointerEvents,visibility,transform",
          pointerEvents: "auto",
          visibility: "visible",
        });
      }
    };

    const handlePageShow = () => {
      resetNavigationState();
      isIntroReadyRef.current = false;
      document.fonts.ready.then(() => {
        if (isDisposed) return;
        isIntroReadyRef.current = true;
        gsap.killTweensOf([group, title, tagline]);
        gsap.set([title, tagline, group], {
          pointerEvents: "none",
        });
        playIntro();
      });
    };

    resetNavigationState();
    gsap.set([title, tagline, group], {
      pointerEvents: "none",
    });

    const handlePopState = () => {
      resetNavigationState();
      if (isIntroReadyRef.current) playIntro();
    };

    document.fonts.ready.then(() => {
      if (isDisposed) return;
      isIntroReadyRef.current = true;
      playIntro();
    });
    window.addEventListener("pageshow", handlePageShow);
    window.addEventListener("popstate", handlePopState);

    return () => {
      isDisposed = true;
      window.removeEventListener("pageshow", handlePageShow);
      window.removeEventListener("popstate", handlePopState);
      introTimelineRef.current?.kill();
      introTimelineRef.current = null;
      navigationTimelineRef.current?.kill();
      navigationTimelineRef.current = null;
      isIntroReadyRef.current = false;
      context.revert();
      if (animationRef.current === context) animationRef.current = null;
    };
  }, []);

  const handleContinue = () => {
    if (isNavigatingRef.current) return;
    isNavigatingRef.current = true;

    const group = groupRef.current;
    const title = titleRef.current;
    const tagline = taglineRef.current;
    const context = animationRef.current;
    if (!group || !title || !tagline || !context || !isIntroReadyRef.current) {
      router.push("/login");
      return;
    }

    introTimelineRef.current?.kill();
    introTimelineRef.current = null;
    navigationTimelineRef.current?.kill();
    context.add(() => {
      gsap.killTweensOf([group, title, tagline]);
      const titleRect = title.getBoundingClientRect();
      const centerShift =
        window.innerWidth / 2 - (titleRect.left + titleRect.width / 2);
      const titleX = Number(gsap.getProperty(title, "x")) + centerShift;

      navigationTimelineRef.current = gsap
        .timeline({
          onComplete: () => {
            gsap.set([title, tagline, group], {
              clearProps: "pointerEvents,visibility,transform,opacity,clipPath",
            });
            gsap.set([buttonRef.current, buttonContainerRef.current], {
              clearProps: "pointerEvents,visibility,transform",
              pointerEvents: "auto",
              visibility: "visible",
            });
            router.push("/login");
          },
        })
        .to(
          tagline,
          {
            opacity: 0,
            clipPath: "inset(0 100% 0 0)",
            duration: 0.45,
            ease: "power2.in",
          },
          0,
        )
        .to(
          title,
          {
            x: titleX,
            duration: 0.65,
            ease: "power3.inOut",
          },
          0,
        );
    });
  };

  return (
    <div ref={rootRef} className="relative h-screen w-full overflow-hidden">
      <img
        src="/bglogin.png"
        className="pointer-events-none absolute inset-0 z-0 w-full object-cover"
        alt="Background"
      />

      <div className="pointer-events-none absolute inset-0 z-10 text-white">
        <div className="absolute left-1/2 top-1/2 -translate-y-1/2">
          <div
            className="invisible flex w-max items-center gap-[clamp(24px,4vw,64px)]"
            ref={groupRef}
          >
            <h1
              className="min-w-max shrink-0 text-5xl font-display sm:text-6xl"
              ref={titleRef}
            >
              HUNIYA
            </h1>
            <h2
              className="w-[clamp(7rem,35vw,11.25rem)] shrink-0 text-xl font-display sm:w-45 sm:text-2xl"
              ref={taglineRef}
            >
              Your Dream Home Starts Here
            </h2>
          </div>
        </div>
      </div>
      <div
        ref={buttonContainerRef}
        className="pointer-events-auto absolute bottom-25 left-1/2 z-30 transform -translate-x-1/2"
      >
        <button
          ref={buttonRef}
          className="flex h-15 w-80 items-center justify-center rounded-[50px] bg-white text-2xl text-black font-crimson-text"
          onClick={handleContinue}
          type="button"
        >
          Continue
        </button>
      </div>
    </div>
  );
}

export default Page;