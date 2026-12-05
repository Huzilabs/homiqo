/**
 * Decorative kitchen-scene background for the top of the coffee beater page:
 * warm cream wash, sunlight streaks, leaf shadows, a wooden board, a potted plant,
 * a line-drawn latte cup and a green wave in the corner. Pure CSS/SVG (no image files),
 * sits behind the page content and ignores clicks. The scene is sticky, so it stays
 * on screen while the visitor scrolls through the product details.
 */
export default function CoffeeBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      {/* cream wash that fades into the normal page background */}
      <div className="absolute inset-0 bg-[linear-gradient(180deg,#F5ECE0_0%,#F8F1E8_88%,rgba(248,241,232,0)_100%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_45%_at_55%_30%,rgba(255,255,255,.75),transparent_70%)]" />

      {/* the scene stays in view while you scroll through the product section (header is ~76px) */}
      <div className="sticky top-[76px] h-[calc(100vh-76px)] max-h-full">
      {/* sunlight streaks from the top-left */}
      <div className="absolute -left-40 -top-20 h-[700px] w-[900px] rotate-[24deg] opacity-60 [background:repeating-linear-gradient(90deg,rgba(255,255,255,.55)_0_38px,transparent_38px_96px)] [mask-image:radial-gradient(ellipse_at_top_left,#000_20%,transparent_70%)]" />

      {/* leaf shadow / plant in the top-left corner */}
      <svg className="absolute -left-10 -top-8 w-[170px] opacity-90 sm:w-[240px] lg:w-[300px]" viewBox="0 0 300 320" fill="none">
        <g fill="#5E8F52">
          <path d="M20 10c60 10 95 45 100 105-55-6-92-45-100-105Z" opacity=".85" />
          <path d="M120 115C150 60 200 40 262 52c-22 55-72 82-142 63Z" opacity=".75" />
          <path d="M60 120c45 20 62 62 52 120-48-22-66-65-52-120Z" opacity=".8" />
          <path d="M0 140c40-5 70 18 82 62-42 6-72-18-82-62Z" opacity=".7" />
          <path d="M140 150c50-10 92 12 118 60-52 12-95-8-118-60Z" opacity=".55" />
        </g>
        <g stroke="#3F6B3A" strokeWidth="2" opacity=".6">
          <path d="M20 10 120 115M120 115l142-63M60 120l52 120M0 140l82 62M140 150l118 60" />
        </g>
      </svg>
      <div className="absolute left-0 top-0 h-[420px] w-[420px] bg-[radial-gradient(circle_at_20%_20%,rgba(94,143,82,.18),transparent_60%)] blur-2xl" />

      {/* wooden board leaning on the left */}
      <svg className="absolute -left-16 top-[26%] hidden w-[150px] lg:block xl:-left-6" viewBox="0 0 150 420" fill="none">
        <defs>
          <linearGradient id="cb-wood" x1="0" x2="1">
            <stop offset="0" stopColor="#9A6A3F" />
            <stop offset=".5" stopColor="#B9844F" />
            <stop offset="1" stopColor="#8E5F37" />
          </linearGradient>
        </defs>
        <path d="M55 0h40a10 10 0 0 1 10 10v70c22 6 36 22 36 46v270a24 24 0 0 1-24 24H33a24 24 0 0 1-24-24V126c0-24 14-40 36-46V10A10 10 0 0 1 55 0Z" fill="url(#cb-wood)" />
        <circle cx="75" cy="38" r="12" fill="#F5ECE0" />
        <g stroke="#7A4E2B" strokeWidth="1.5" opacity=".35">
          <path d="M30 140c20 60-10 140 10 250M60 120c15 90-12 170 6 290M100 130c-14 80 14 170-4 280M122 150c-10 70 8 150 0 230" />
        </g>
      </svg>

      {/* potted plant, bottom-left */}
      <svg className="absolute -left-4 bottom-20 hidden w-[150px] lg:block xl:left-6" viewBox="0 0 160 220" fill="none">
        <g fill="#4F8A47">
          <path d="M80 110C70 70 40 50 10 52c8 34 34 56 70 58Z" />
          <path d="M80 110c8-42 36-64 68-64-6 36-32 60-68 64Z" />
          <path d="M80 112C76 64 82 30 96 6c14 34 8 72-16 106Z" opacity=".9" />
          <path d="M78 114C62 84 34 80 6 92c18 26 44 32 72 22Z" opacity=".85" />
          <path d="M82 114c22-26 52-30 74-16-20 24-48 28-74 16Z" opacity=".85" />
        </g>
        <path d="M34 118h92l-10 92a10 10 0 0 1-10 9H54a10 10 0 0 1-10-9l-10-92Z" fill="#E9DCC8" />
        <path d="M34 118h92v12H34z" fill="#DCCBB2" />
        <g stroke="#CDB998" strokeWidth="2" opacity=".7">
          <path d="M52 134l6 78M68 134l3 80M84 134v80M100 134l-3 80M116 134l-6 78" />
        </g>
      </svg>

      {/* folded striped tea towel */}
      <div className="absolute -left-6 bottom-4 hidden h-16 w-44 -rotate-6 rounded-md shadow-sm lg:block [background:repeating-linear-gradient(90deg,#F1EADF_0_14px,#7FA08A_14px_18px,#F1EADF_18px_30px)]" />

      {/* line-drawn latte cup on the right */}
      <svg className="absolute right-[2%] top-[34%] hidden w-[170px] opacity-60 min-[1600px]:block" viewBox="0 0 180 150" fill="none" stroke="#7A6A58" strokeWidth="2.2" strokeLinecap="round">
        <path d="M40 8c-6 10 6 16 0 26M56 4c-6 12 6 18 0 30M72 8c-6 10 6 16 0 26" opacity=".7" />
        <ellipse cx="80" cy="64" rx="66" ry="18" />
        <path d="M14 64c2 44 30 70 66 70s64-26 66-70" />
        <path d="M144 76c24-6 34 10 26 24-8 12-22 12-32 8" />
        <path d="M80 72c-8-8-20-4-18 4 2 6 18 12 18 12s16-6 18-12c2-8-10-12-18-4Z" />
        <ellipse cx="80" cy="142" rx="74" ry="6" opacity=".6" />
      </svg>
      <svg className="absolute right-[11%] top-[31%] hidden w-10 opacity-50 min-[1600px]:block" viewBox="0 0 40 40" fill="none" stroke="#7A6A58" strokeWidth="2" strokeLinecap="round">
        <path d="M6 34 14 20M20 30l2-16M30 34l6-12" />
      </svg>

      {/* green wave on the right edge: bulges in and curves back out, so it never ends in a hard line */}
      <svg className="absolute -right-6 bottom-[6%] hidden w-[430px] lg:block" viewBox="0 0 430 520" fill="none">
        <path d="M430 0C330 70 270 160 262 260s60 200 168 260V0Z" fill="#2E6B4F" opacity=".22" />
        <path d="M430 60C350 120 306 196 300 280s48 168 130 210V60Z" fill="#1F5A40" />
        <path d="M430 170c-52 40-80 92-82 146s28 102 82 128V170Z" fill="#17442F" />
      </svg>
      </div>
    </div>
  );
}
