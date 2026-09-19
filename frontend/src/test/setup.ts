import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Sans les globals vitest, @testing-library/react ne nettoie pas automatiquement le DOM
// entre les tests : on le fait explicitement pour éviter les faux positifs entre tests.
afterEach(() => {
  cleanup();
});
