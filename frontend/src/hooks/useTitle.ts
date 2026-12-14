import { useEffect } from "react";

export function useTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} · andon` : "andon";
    return () => {
      document.title = "andon";
    };
  }, [title]);
}
