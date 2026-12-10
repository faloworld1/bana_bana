export interface GpsCoordinates {
  latitude: number;
  longitude: number;
}

export type GpsResult =
  | { ok: true; coordinates: GpsCoordinates }
  | { ok: false };

export function getBrowserLocation(): Promise<GpsResult> {
  if (!navigator.geolocation) return Promise.resolve({ ok: false });

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({
          ok: true,
          coordinates: {
            latitude: coords.latitude,
            longitude: coords.longitude,
          },
        }),
      () => resolve({ ok: false }),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  });
}
