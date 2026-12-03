import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { api } from '../api/client';

/**
 * Global client state.
 *
 * The store is now a cache in front of the PHP API: every collection is loaded
 * from MySQL on sign-in and every mutation goes through the API before the
 * local copy is updated. Nothing is seeded locally any more.
 */
let bootstrapPromise = null;

export const useStore = create(
  persist(
    (set, get) => ({
      // ── theme ──────────────────────────────────────────────────────────────
      themeMode: 'dark',
      toggleTheme: () =>
        set((s) => ({ themeMode: s.themeMode === 'dark' ? 'light' : 'dark' })),

      // ── auth / app state ───────────────────────────────────────────────────
      currentUser: null,
      booting: true,
      loading: false,
      error: '',

      /**
       * Restore the session from the server (httpOnly cookie) and load data.
       * Guarded so React StrictMode's double effect does not call it twice.
       */
      bootstrap: () => {
        if (bootstrapPromise) return bootstrapPromise;

        bootstrapPromise = (async () => {
          set({ booting: true, error: '' });
          try {
            await api.ensureCsrf();
            const { user } = await api.get('/auth/me');
            set({ currentUser: user });
            await get().loadAll();
          } catch (err) {
            if (err.status !== 401) {
              set({ error: err.message });
            }
            set({ currentUser: null });
          } finally {
            set({ booting: false });
          }
        })().finally(() => {
          bootstrapPromise = null;
        });

        return bootstrapPromise;
      },

      login: async (email, password) => {
        await api.ensureCsrf();
        set({ error: '' });

        const data = await api.post('/auth/login', { email, password });
        api.setCsrf(data.csrf_token);
        set({ currentUser: data.user });

        try {
          await get().loadAll();
        } catch (err) {
          set({ error: err.message });
        }

        return data.user;
      },

      logout: async () => {
        try {
          await api.post('/auth/logout');
        } catch {
          /* the session may already be gone; clearing local state is enough */
        }

        api.clearCsrf();
        set({
          currentUser: null,
          computers: [],
          reservations: [],
          maintenanceJobs: [],
          usageLogs: [],
          error: '',
        });
      },

      // ── collections ────────────────────────────────────────────────────────
      computers: [],
      reservations: [],
      maintenanceJobs: [],
      usageLogs: [],

      loadAll: async () => {
        const currentUser = get().currentUser;
        const isStaff = currentUser?.role === 'staff';
        const isStudent = currentUser?.role === 'student';
        set({ loading: true });
        if (isStaff) set({ maintenanceJobs: [], usageLogs: [] });
        try {
          const [computers, reservations, maintenanceJobs, usageLogs] = await Promise.all([
            api.get('/computers'),
            api.get('/reservations'),
            isStaff ? Promise.resolve({ items: [] }) : api.get('/maintenance'),
            isStaff ? Promise.resolve({ items: [] }) : api.get('/usage-logs'),
          ]);

          const visibleReservations = isStudent
            ? reservations.items.filter(
                (reservation) =>
                  String(reservation.studentEmail).toLowerCase()
                  === String(currentUser.email).toLowerCase()
              )
            : reservations.items;
          const visibleUsageLogs = isStudent
            ? usageLogs.items.filter(
                (log) => String(log.user).toLowerCase() === String(currentUser.name).toLowerCase()
              )
            : usageLogs.items;

          set({
            computers: computers.items,
            reservations: visibleReservations,
            maintenanceJobs: maintenanceJobs.items,
            usageLogs: visibleUsageLogs,
          });
        } finally {
          set({ loading: false });
        }
      },

      // ── computers ──────────────────────────────────────────────────────────
      addComputer: async (payload) => {
        const created = await api.post('/computers', payload);
        set((s) => ({ computers: [...s.computers, created] }));
        return created;
      },

      updateComputer: async (id, payload) => {
        let updated;

        if (typeof FormData !== 'undefined' && payload instanceof FormData) {
          // Multipart bodies are only parsed by PHP on POST; the backend
          // converts _method=PUT back into the real verb.
          payload.append('_method', 'PUT');
          updated = await api.post(`/computers/${id}`, payload);
        } else {
          updated = await api.put(`/computers/${id}`, payload);
        }

        set((s) => ({
          computers: s.computers.map((c) => (c.id === id ? updated : c)),
        }));

        return updated;
      },

      deleteComputer: async (id) => {
        await api.delete(`/computers/${id}`);
        set((s) => ({
          computers: s.computers.filter((c) => c.id !== id),
          reservations: s.reservations.filter((r) => r.computerId !== id),
          maintenanceJobs: s.maintenanceJobs.filter((m) => m.computerId !== id),
          usageLogs: s.usageLogs.filter((u) => u.computerId !== id),
        }));
      },

      // ── reservations ───────────────────────────────────────────────────────
      addReservation: async (reservation) => {
        const created = await api.post('/reservations', reservation);
        set((s) => ({ reservations: [...s.reservations, created] }));
        return created;
      },

      updateReservation: async (id, updates) => {
        const updated = await api.put(`/reservations/${id}`, updates);
        set((s) => ({
          reservations: s.reservations.map((r) => (r.id === id ? updated : r)),
        }));
        return updated;
      },

      deleteReservation: async (id) => {
        const state = get();
        const reservation = state.reservations.find((r) => r.id === id);
        const user = state.currentUser;

        // Same client-side guard as before; the API enforces it as well.
        if (user?.role === 'student') {
          const ownsIt = reservation && reservation.studentEmail === user.email;
          if (!ownsIt || reservation.status !== 'Pending') {
            throw new Error('Only your own pending reservations can be deleted.');
          }
        }

        await api.delete(`/reservations/${id}`);
        set((s) => ({
          reservations: s.reservations.filter((r) => r.id !== id),
        }));
      },

      // conflict check: same computer, same date, overlapping times
      hasConflict: (computerId, date, startTime, endTime, excludeId = null) => {
        const { reservations } = get();

        return reservations
          .filter(
            (r) =>
              r.computerId === computerId &&
              r.date === date &&
              r.status !== 'Cancelled' &&
              r.id !== excludeId
          )
          .some((r) => startTime < r.endTime && endTime > r.startTime);
      },

      // ── maintenance ────────────────────────────────────────────────────────
      addMaintenanceJob: async (job) => {
        const created = await api.post('/maintenance', job);
        set((s) => ({ maintenanceJobs: [...s.maintenanceJobs, created] }));
        return created;
      },

      updateMaintenanceJob: async (id, updates) => {
        const updated = await api.put(`/maintenance/${id}`, updates);
        set((s) => ({
          maintenanceJobs: s.maintenanceJobs.map((m) => (m.id === id ? updated : m)),
        }));
        return updated;
      },

      deleteMaintenanceJob: async (id) => {
        await api.delete(`/maintenance/${id}`);
        set((s) => ({
          maintenanceJobs: s.maintenanceJobs.filter((m) => m.id !== id),
        }));
      },

      // ── usage logs ─────────────────────────────────────────────────────────
      addUsageLog: async (log) => {
        const created = await api.post('/usage-logs', log);
        set((s) => ({ usageLogs: [...s.usageLogs, created] }));
        return created;
      },

      deleteUsageLog: async (id) => {
        await api.delete(`/usage-logs/${id}`);
        set((s) => ({ usageLogs: s.usageLogs.filter((u) => u.id !== id) }));
      },
    }),
    {
      // New key: the old persisted mock arrays must not be rehydrated.
      name: 'lab-manager-session',
      version: 1,
      partialize: (state) => ({
        themeMode: state.themeMode,
        currentUser: state.currentUser,
      }),
    }
  )
);
