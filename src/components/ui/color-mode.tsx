"use client"

import type { IconButtonProps, SpanProps } from "@chakra-ui/react"
import { IconButton, Skeleton, Span } from "@chakra-ui/react"
import * as React from "react"
import { LuMoon, LuSun } from "react-icons/lu"

export interface ColorModeProviderProps {
  children?: React.ReactNode
}

type ColorMode = "light" | "dark"

export type UiAccessibilityPreferences = {
  text_size?: "normal" | "large";
  density?: "comfortable" | "compact";
  seasonal_theme?: "classic" | "christmas" | "halloween" | "ocean" | "spring";
  reduce_motion?: boolean;
};

const seasonalThemeColors: Record<
  Exclude<NonNullable<UiAccessibilityPreferences["seasonal_theme"]>, "classic">,
  { accent: string; scale: string[] }
> = {
  christmas: {
    accent: "#22c55e",
    scale: ["#f0fdf4", "#dcfce7", "#22c55e", "#16a34a", "#15803d", "#166534", "#14532d", "#052e16", "#022c22"],
  },
  halloween: {
    accent: "#f97316",
    scale: ["#fff7ed", "#ffedd5", "#fb923c", "#f97316", "#ea580c", "#c2410c", "#9a3412", "#7c2d12", "#431407"],
  },
  ocean: {
    accent: "#38bdf8",
    scale: ["#f0f9ff", "#e0f2fe", "#38bdf8", "#0ea5e9", "#0284c7", "#0369a1", "#075985", "#0c4a6e", "#082f49"],
  },
  spring: {
    accent: "#4ade80",
    scale: ["#f0fdf4", "#dcfce7", "#4ade80", "#22c55e", "#16a34a", "#15803d", "#166534", "#14532d", "#052e16"],
  },
};

export function applyUiAccessibilityPreferences(preferences: UiAccessibilityPreferences) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const seasonalTheme = preferences.seasonal_theme || "classic";
  root.dataset.textSize = preferences.text_size || "normal";
  root.dataset.density = preferences.density || "comfortable";
  root.dataset.seasonalTheme = seasonalTheme;
  root.dataset.reduceMotion = String(Boolean(preferences.reduce_motion));
  root.style.removeProperty("--soland-accent-text");
  for (let step = 100; step <= 900; step += 100) {
    root.style.removeProperty(`--chakra-colors-yellow-${step}`);
  }
  if (seasonalTheme === "classic") return;

  const theme = seasonalThemeColors[seasonalTheme];
  root.style.setProperty("--soland-accent-text", theme.accent);
  theme.scale.forEach((color, index) => {
    root.style.setProperty(`--chakra-colors-yellow-${(index + 1) * 100}`, color);
  });
}

interface ThemeContextValue {
  colorMode: ColorMode
  setColorMode: (mode: ColorMode) => void
  toggleColorMode: () => void
}

const ThemeContext = React.createContext<ThemeContextValue | undefined>(undefined)

function getInitialTheme(): ColorMode {
  try {
    if (typeof window === "undefined") return "light"
    const stored = window.localStorage.getItem("theme")
    if (stored === "light" || stored === "dark") return stored
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
    return prefersDark ? "dark" : "light"
  } catch {
    return "light"
  }
}

let currentColorMode: ColorMode = "light"
const colorModeListeners = new Set<() => void>()

function subscribeColorMode(listener: () => void) {
  colorModeListeners.add(listener)
  return () => colorModeListeners.delete(listener)
}

function getColorModeSnapshot(): ColorMode {
  return currentColorMode
}

function setCurrentColorMode(mode: ColorMode) {
  if (currentColorMode === mode) return
  currentColorMode = mode
  colorModeListeners.forEach((listener) => listener())
}

export function ColorModeProvider({ children }: React.PropsWithChildren<ColorModeProviderProps>) {
  const colorMode: ColorMode = React.useSyncExternalStore<ColorMode>(subscribeColorMode, getColorModeSnapshot, () => "light")

  React.useEffect(() => {
    setCurrentColorMode(getInitialTheme())
  }, [])

  React.useEffect(() => {
    try {
      const root = document.documentElement
      root.classList.toggle("dark", colorMode === "dark")
      root.classList.toggle("light", colorMode === "light")
      window.localStorage.setItem("theme", colorMode)
    } catch {
      return
    }
  }, [colorMode])

  React.useEffect(() => {
    try {
      const storedPreferences = window.localStorage.getItem("soland-ui-preferences")
      if (storedPreferences) applyUiAccessibilityPreferences(JSON.parse(storedPreferences))
      const handlePreferencesUpdated = () => {
        const preferences = window.localStorage.getItem("soland-ui-preferences")
        if (preferences) applyUiAccessibilityPreferences(JSON.parse(preferences))
      }
      window.addEventListener("soland-preferences-updated", handlePreferencesUpdated)
      return () => window.removeEventListener("soland-preferences-updated", handlePreferencesUpdated)
    } catch {
      return
    }
  }, [])

  const setColorMode = (mode: ColorMode) => setCurrentColorMode(mode)
  const toggleColorMode = () => setCurrentColorMode(currentColorMode === "dark" ? "light" : "dark")

  return (
    <ThemeContext.Provider value={{ colorMode, setColorMode, toggleColorMode }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useColorMode(): ThemeContextValue {
  const ctx = React.useContext(ThemeContext)
  if (!ctx) throw new Error("useColorMode must be used within ColorModeProvider")
  return ctx
}

export function useColorModeValue<T>(light: T, dark: T) {
  const { colorMode } = useColorMode()
  return colorMode === "dark" ? dark : light
}

export function ColorModeIcon() {
  const { colorMode } = useColorMode()
  return colorMode === "dark" ? <LuMoon /> : <LuSun />
}

type ColorModeButtonProps = Omit<IconButtonProps, "aria-label">

export const ColorModeButton = React.forwardRef<HTMLButtonElement, ColorModeButtonProps>(function ColorModeButton(props, ref) {
  const { colorMode, toggleColorMode } = useColorMode()
  const label = colorMode === "dark" ? "Activar modo día" : "Activar modo noche"

  return (
    <React.Suspense fallback={<Skeleton boxSize="9" />}>
      <IconButton
        onClick={toggleColorMode}
        variant="ghost"
        aria-label={label}
        title={label}
        size="sm"
        ref={ref}
        {...props}
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ColorModeIcon />
      </IconButton>
    </React.Suspense>
  )
})

export const LightMode = React.forwardRef<HTMLSpanElement, SpanProps>(function LightMode(props, ref) {
  return (
    <Span color="fg" display="contents" className="chakra-theme light" colorPalette="gray" colorScheme="light" ref={ref} {...props} />
  )
})

export const DarkMode = React.forwardRef<HTMLSpanElement, SpanProps>(function DarkMode(props, ref) {
  return (
    <Span color="fg" display="contents" className="chakra-theme dark" colorPalette="gray" colorScheme="dark" ref={ref} {...props} />
  )
})
