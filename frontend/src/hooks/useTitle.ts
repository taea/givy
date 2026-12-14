import { useEffect } from "react";

export function useTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} · Andon` : "Andon";
    return () => {
      document.title = "Andon";
    };
  }, [title]);
}
