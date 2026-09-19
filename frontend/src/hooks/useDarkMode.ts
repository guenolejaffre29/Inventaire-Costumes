import { useEffect, useState } from "react";

function getInitialDarkMode(): boolean {
  try {
    const stored = localStorage.getItem("dark-mode");
    if (stored !== null) return stored === "true";
  } catch {
    // localStorage indisponible (navigation privée...) : on retombe sur la préférence système.
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
}

export function useDarkMode(): [boolean, (value: boolean) => void] {
  const [isDark, setIsDark] = useState(getInitialDarkMode);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
    try {
      localStorage.setItem("dark-mode", String(isDark));
    } catch {
      // silencieux : préférence simplement non mémorisée pour ce viewer
    }
  }, [isDark]);

  return [isDark, setIsDark];
}
