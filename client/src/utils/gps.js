/**
 * Samples browser geolocation via watchPosition for up to `maxWaitMs`
 * and returns the reading with the lowest accuracy radius (in meters).
 * Resolves early once accuracy <= `targetAccuracyMeters`.
 */
export function getBestBrowserPosition({
  maxWaitMs = 6000,
  targetAccuracyMeters = 20,
  timeoutMs = 15000
} = {}) {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject({ code: 0, message: 'Geolocation not supported in this browser.' });
      return;
    }

    let bestPos = null;
    let settled = false;
    let watchId = null;
    let waitTimer = null;
    let hardTimer = null;

    const cleanup = () => {
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }
      if (waitTimer) clearTimeout(waitTimer);
      if (hardTimer) clearTimeout(hardTimer);
    };

    const finishSuccess = (pos) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6)),
        accuracy: Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : null
      });
    };

    const finishError = (err) => {
      if (settled) return;
      if (bestPos) {
        finishSuccess(bestPos);
        return;
      }
      settled = true;
      cleanup();
      reject(err || { code: 2, message: 'Unable to detect GPS location.' });
    };

    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const acc = Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : Infinity;
        if (!bestPos || acc < (Number.isFinite(bestPos.coords.accuracy) ? bestPos.coords.accuracy : Infinity)) {
          bestPos = pos;
        }
        if (acc <= targetAccuracyMeters) {
          finishSuccess(pos);
          return;
        }
        if (!waitTimer) {
          waitTimer = setTimeout(() => {
            if (bestPos) finishSuccess(bestPos);
          }, maxWaitMs);
        }
      },
      (err) => {
        if (err?.code === 1) {
          finishError(err);
        }
      },
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 0 }
    );

    hardTimer = setTimeout(() => {
      finishError({ code: 3, message: 'GPS detection timed out.' });
    }, timeoutMs);
  });
}
