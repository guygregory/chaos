// Chaos 2026 - async event bus.
// The game core emits semantic events; the presentation layer subscribes and
// may return promises (animations/sound) that the core awaits before
// continuing. With no subscribers the core runs headless at full speed.
export function createBus() {
  const handlers = new Map();

  return {
    // Subscribe to an event type ('*' receives everything). Returns an
    // unsubscribe function.
    on(type, fn) {
      if (!handlers.has(type)) handlers.set(type, new Set());
      handlers.get(type).add(fn);
      return () => handlers.get(type).delete(fn);
    },

    // Emit an event and wait for every handler to finish.
    async emit(type, payload = {}) {
      const list = [
        ...(handlers.get(type) ?? []),
        ...(handlers.get("*") ?? []),
      ];
      for (const fn of list) await fn(payload, type);
    },
  };
}
