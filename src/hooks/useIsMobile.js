import { useEffect, useState } from "react";

/** Largeur sous laquelle le site passe en mise en page mobile (menu burger, pop-ups). */
export const MOBILE_QUERY = "(max-width: 760px)";

export function useIsMobile() {
  const [mobile, setMobile] = useState(() => window.matchMedia(MOBILE_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_QUERY);
    const update = () => setMobile(mq.matches);
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return mobile;
}
