"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import gsap from "gsap";

function Page() {
  const router = useRouter();
  const titleRef = useRef(null);
  const taglineRef = useRef(null);
  const isNavigatingRef = useRef(false);

  useEffect(() => {
    const title = titleRef.current;
    const tagline = taglineRef.current;
    if (!title || !tagline) return;

    const shiftLeft = Math.min(window.innerWidth * 0.25, 220);
    const taglineX = title.getBoundingClientRect().width / 2 - shiftLeft + 20;
    let timeline;

    const playIntro = () => {
      timeline?.kill();
      gsap.set(title, { x: 0 });
      gsap.set(tagline, {
        x: taglineX - 25,
        opacity: 1,
        clipPath: "inset(0 100% 0 0)",
      });

      timeline = gsap.timeline();
      timeline.to(title, {
        x: -shiftLeft,
        duration: 0.9,
        ease: "power3.inOut",
      });
      timeline.to(tagline, {
        x: taglineX,
        clipPath: "inset(0 0% 0 0)",
        duration: 0.7,
        ease: "power2.out",
      });
    };

    const handlePageShow = (event) => {
      if (!event.persisted) return;
      isNavigatingRef.current = false;
      playIntro();
    };

    playIntro();
    window.addEventListener("pageshow", handlePageShow);

    return () => {
      window.removeEventListener("pageshow", handlePageShow);
      timeline?.kill();
      gsap.set([title, tagline], { clearProps: "transform,opacity,clip-path" });
    };
  }, []);

  const handleContinue = () => {
    if (isNavigatingRef.current) return;
    isNavigatingRef.current = true;

    const title = titleRef.current;
    const tagline = taglineRef.current;
    if (!title || !tagline) {
      router.push("/login");
      return;
    }

    gsap.killTweensOf([title, tagline]);
    const titleRect = title.getBoundingClientRect();
    const centerShift =
      window.innerWidth / 2 - (titleRect.left + titleRect.width / 2);
    const titleX = Number(gsap.getProperty(title, "x")) + centerShift;

    gsap
      .timeline({ onComplete: () => router.push("/login") })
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
  };

  return (
    <div className="relative h-screen w-full overflow-hidden">
      <img
        src="/bglogin.png"
        className="absolute inset-0 z-0 w-full object-cover"
        alt="Background"
      />

      <div className="absolute inset-0 z-10 text-white">
        <h1
          className="absolute left-60 top-1/2 -translate-x-1/2 -translate-y-1/2 text-5xl font-display sm:text-6xl"
          ref={titleRef}
        >
          HUNIYA
        </h1>
        <h2
          className="absolute left-65 top-1/2 w-36 -translate-y-1/2 text-xl font-display sm:w-45 sm:text-2xl"
          ref={taglineRef}
        >
          Your Dream Home Starts Here
        </h2>
      </div>
      <div className="absolute bottom-25 left-1/2 transform -translate-x-1/2 z-10">
      <button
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