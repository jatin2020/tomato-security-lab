"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { api } from "@/lib/api";
import { useAuth } from "./AuthContext";

export type LocationSource = "auto" | "manual" | "profile" | "default";

export const POPULAR_CITIES = [
  "Bengaluru",
  "Mumbai",
  "New Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
  "Kolkata",
  "Gurugram",
];

const STORAGE_KEY = "tomato_location_v1";
const DEFAULT_CITY = "Bengaluru";
const AUTO_REFRESH_TTL_MS = 60 * 60 * 1000;

interface StoredLocation {
  city: string;
  locality: string | null;
  state: string | null;
  source: LocationSource;
  updatedAt: number;
}

interface DetectedLocation {
  city: string;
  locality: string | null;
  state: string | null;
}

interface LocationContextValue {
  city: string;
  locality: string | null;
  stateName: string | null;
  source: LocationSource;
  detecting: boolean;
  error: string | null;
  detectCurrentLocation: (options?: { silent?: boolean }) => Promise<DetectedLocation | null>;
  setManualCity: (city: string, locality?: string | null) => Promise<void>;
  clearError: () => void;
}

const LocationContext = createContext<LocationContextValue | undefined>(undefined);

function readStoredLocation(): StoredLocation | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredLocation>;
    if (!parsed.city || typeof parsed.city !== "string") return null;
    return {
      city: parsed.city,
      locality: typeof parsed.locality === "string" ? parsed.locality : null,
      state: typeof parsed.state === "string" ? parsed.state : null,
      source:
        parsed.source === "auto" ||
        parsed.source === "manual" ||
        parsed.source === "profile"
          ? parsed.source
          : "default",
      updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

function writeStoredLocation(loc: StoredLocation): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(loc));
  } catch {
    // ignore storage errors
  }
}

function getBrowserCoordinates(): Promise<{ lat: number; lon: number }> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      reject(new Error("Location service is not supported by this browser."));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          lat: position.coords.latitude,
          lon: position.coords.longitude,
        });
      },
      (geoErr) => {
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          reject(
            new Error(
              "Location permission denied. Allow location access in your browser or choose your city manually."
            )
          );
          return;
        }
        if (geoErr.code === geoErr.POSITION_UNAVAILABLE) {
          reject(
            new Error("Current location is unavailable. Please choose your city manually.")
          );
          return;
        }
        if (geoErr.code === geoErr.TIMEOUT) {
          reject(
            new Error("Location request timed out. Please retry or select your city manually.")
          );
          return;
        }
        reject(new Error("Unable to fetch your current location."));
      },
      {
        enableHighAccuracy: false,
        timeout: 10000,
        maximumAge: 300000,
      }
    );
  });
}

export function LocationProvider({ children }: { children: React.ReactNode }) {
  const { user, refreshUser } = useAuth();
  const userRef = useRef(user);
  userRef.current = user;

  const [city, setCity] = useState(DEFAULT_CITY);
  const [locality, setLocality] = useState<string | null>(null);
  const [stateName, setStateName] = useState<string | null>(null);
  const [source, setSource] = useState<LocationSource>("default");
  const [detecting, setDetecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sourceRef = useRef<LocationSource>("default");
  sourceRef.current = source;

  const autoAttemptedRef = useRef(false);

  const syncUserCityIfLoggedIn = useCallback(
    async (nextCity: string) => {
      const activeUser = userRef.current;
      if (!activeUser || activeUser.city === nextCity) return;
      try {
        await api.updateProfile({ city: nextCity });
        await refreshUser();
      } catch {
        // non-fatal profile sync error
      }
    },
    [refreshUser]
  );

  const detectCurrentLocation = useCallback(
    async (options?: { silent?: boolean }): Promise<DetectedLocation | null> => {
      const silent = options?.silent ?? false;
      setDetecting(true);
      if (!silent) {
        setError(null);
      }

      try {
        const { lat, lon } = await getBrowserCoordinates();
        const result = await api.reverseGeocode(lat, lon);
        const detectedCity = result.city.trim();
        if (!detectedCity) {
          throw new Error("Could not determine city name from your coordinates.");
        }

        const nextLoc: StoredLocation = {
          city: detectedCity,
          locality: result.locality || null,
          state: result.state || null,
          source: "auto",
          updatedAt: Date.now(),
        };

        setCity(nextLoc.city);
        setLocality(nextLoc.locality);
        setStateName(nextLoc.state);
        setSource("auto");
        setError(null);
        writeStoredLocation(nextLoc);

        await syncUserCityIfLoggedIn(nextLoc.city);
        return {
          city: nextLoc.city,
          locality: nextLoc.locality,
          state: nextLoc.state,
        };
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : "Unable to detect your current city.";
        setError(msg);
        return null;
      } finally {
        setDetecting(false);
      }
    },
    [syncUserCityIfLoggedIn]
  );

  const setManualCity = useCallback(
    async (nextCityRaw: string, nextLocality: string | null = null) => {
      const cleanCity = nextCityRaw.trim();
      if (!cleanCity) return;

      const nextLoc: StoredLocation = {
        city: cleanCity,
        locality: nextLocality,
        state: null,
        source: "manual",
        updatedAt: Date.now(),
      };
      setCity(nextLoc.city);
      setLocality(nextLoc.locality);
      setStateName(null);
      setSource("manual");
      setError(null);
      writeStoredLocation(nextLoc);

      await syncUserCityIfLoggedIn(cleanCity);
    },
    [syncUserCityIfLoggedIn]
  );

  const clearError = useCallback(() => setError(null), []);

  // Hydrate location on mount and automatically detect if none saved (or stale auto location)
  useEffect(() => {
    if (autoAttemptedRef.current) return;
    autoAttemptedRef.current = true;

    const saved = readStoredLocation();
    if (saved) {
      setCity(saved.city);
      setLocality(saved.locality);
      setStateName(saved.state);
      setSource(saved.source);
      if (saved.source === "auto" && Date.now() - saved.updatedAt > AUTO_REFRESH_TTL_MS) {
        void detectCurrentLocation({ silent: true });
      }
      return;
    }

    void detectCurrentLocation({ silent: true });
  }, [detectCurrentLocation]);

  // Fall back to authenticated user's saved profile city when no browser/manual location is set
  useEffect(() => {
    if (user?.city && sourceRef.current === "default") {
      setCity(user.city);
      setSource("profile");
    }
  }, [user]);

  return (
    <LocationContext.Provider
      value={{
        city,
        locality,
        stateName,
        source,
        detecting,
        error,
        detectCurrentLocation,
        setManualCity,
        clearError,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
}

export function useLocation() {
  const ctx = useContext(LocationContext);
  if (!ctx) throw new Error("useLocation must be used inside LocationProvider");
  return ctx;
}
