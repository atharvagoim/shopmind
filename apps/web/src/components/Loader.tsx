import { useEffect, useState } from "react";

// What a search does, shown in turn. They rotate on a timer and do not measure progress.
const STEPS = ["Searching the stores", "Reading prices and ratings", "Checking what matches", "Ranking the best ones"];

export default function Loader() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setStep((s) => (s + 1) % STEPS.length), 2200);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="loader" role="status">
      <p key={step}>{STEPS[step]}…</p>
      <div className="loader-bar" aria-hidden="true"><i /></div>
    </div>
  );
}
