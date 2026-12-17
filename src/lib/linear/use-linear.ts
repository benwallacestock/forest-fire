import { useCallback, useEffect, useMemo, useState } from 'react'
import type { LinearScope } from '../dashboard/types'
import { loadIssuesCache, loadLinearAuth, saveIssuesCache, saveLinearAuth } from '../storage/local-storage'
import { type LinearAPIError, LinearClient } from './client'
import { LINEAR_CLIENT_ID } from './config'

import { refreshAuth } from './oauth'
import type { LinearIssue } from './types'

// Refresh tokens are single-use, so parallel requests must share one refresh.
let refreshing: Promise<string | null> | null = null

/** Get a working token after Linear rejected the stored one, or forget the connection if that isn't possible. */
function renewStoredAuth(): Promise<string | null> {
  refreshing ??= (async () => {
    const stored = loadLinearAuth()
    try {
      // An API key can't be renewed: once Linear rejects it, it's gone.
      if (stored?.kind !== 'oauth' || !LINEAR_CLIENT_ID || !stored.refreshToken) return null
      const fresh = await refreshAuth(LINEAR_CLIENT_ID, stored.refreshToken)
      saveLinearAuth({
        kind: 'oauth',
        token: fresh.accessToken,
        refreshToken: fresh.refreshToken,
        expiresAt: fresh.expiresAt,
      })
      return fresh.accessToken
    } catch {
      return null
    }
  })().then((token) => {
    if (!token) saveLinearAuth(null)
    refreshing = null
    return token
  })
  return refreshing
}

/** Construct a LinearClient from the stored connection, or null if there is none. */
export function useLinearClient(): LinearClient | null {
  const auth = loadLinearAuth()
  return useMemo(() => {
    if (!auth) return null
    return new LinearClient({ token: auth.token, kind: auth.kind, refresh: renewStoredAuth })
  }, [auth?.token, auth?.kind])
}

export interface UseScopeIssuesState {
  issues: LinearIssue[] | null
  loading: boolean
  progress: { done: number; total: number; ident: string } | null
  error: string | null
  fetchedAt: number | null
  refresh: () => Promise<void>
}

const STALE_AFTER_MS = 5 * 60 * 1000 // 5 minutes — auto-refresh in background

/**
 * Fetches issues for the given scope and tracks loading / progress / error state.
 *
 * Caching strategy:
 *  - On mount / scope change: serve cached issues immediately (zero latency).
 *  - Then refresh from Linear in the background ONLY if the cache is older than 5 min,
 *    or if there's no cache yet.
 *  - "Refresh" button always re-fetches regardless of cache age.
 */
export function useScopeIssues(
  scope: LinearScope | null,
  /**
   * `light` fetches the tickets without their status history and doesn't cache
   * them: quick, and enough for the editor's pickers and previews. The burnup
   * needs the history, so the dashboard itself never uses it.
   */
  options: { light?: boolean } = {},
): UseScopeIssuesState {
  const light = !!options.light
  const client = useLinearClient()
  const [issues, setIssues] = useState<LinearIssue[] | null>(null)
  const [fetchedAt, setFetchedAt] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number; ident: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!client || !scope) return
    setLoading(true)
    setError(null)
    setProgress(null)
    try {
      const arg: string | Record<string, unknown> =
        scope.mode === 'milestone'
          ? scope.milestoneId
          : scope.mode === 'project'
            ? scope.projectId
            : scope.mode === 'cycle'
              ? scope.cycleId
              : scope.filter
      const fetched = await client.fetchScopeIssues(
        scope.mode,
        arg,
        (done, total, ident) => setProgress({ done, total, ident }),
        { history: !light },
      )
      setIssues(fetched)
      const now = Date.now()
      setFetchedAt(now)
      if (!light) saveIssuesCache(scope, fetched)
    } catch (e) {
      const err = e as LinearAPIError
      if (err.status === 403) saveLinearAuth(null)
      setError(err.message || String(e))
    } finally {
      setLoading(false)
      setProgress(null)
    }
  }, [client, scope, light])

  // On scope change: hydrate from cache instantly, then background-refresh if stale.
  useEffect(() => {
    if (!scope) {
      setIssues(null)
      setFetchedAt(null)
      return
    }
    const cached = loadIssuesCache(scope)
    if (cached) {
      setIssues(cached.issues as LinearIssue[])
      setFetchedAt(cached.fetchedAt)
    } else {
      // Nothing known about this scope yet: don't keep showing the last one's tickets.
      setIssues(null)
      setFetchedAt(null)
    }
    const stale = !cached || Date.now() - cached.fetchedAt > STALE_AFTER_MS
    if (stale) void refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    scope?.mode,
    (scope as { milestoneId?: string })?.milestoneId,
    (scope as { projectId?: string })?.projectId,
    (scope as { cycleId?: string })?.cycleId,
  ])

  // Auto-refresh when tab regains visibility, throttled (and only if stale)
  useEffect(() => {
    let last = 0
    function onVis() {
      if (document.visibilityState !== 'visible') return
      const now = Date.now()
      if (now - last < 30_000) return
      if (fetchedAt && now - fetchedAt < STALE_AFTER_MS) return // still fresh
      last = now
      void refresh()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [refresh, fetchedAt])

  return { issues, loading, progress, error, fetchedAt, refresh }
}
