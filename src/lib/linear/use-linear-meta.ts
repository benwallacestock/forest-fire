import { useCallback, useEffect, useState } from 'react'
import { useLinearClient } from './use-linear'

export interface LinearTeam {
  id: string
  name: string
  key: string
}
export interface LinearProject {
  id: string
  name: string
  startDate: string | null
  targetDate: string | null
}
export interface LinearCycle {
  id: string
  name: string | null
  number: number
  startsAt: string
  endsAt: string
}
export interface LinearMilestone {
  id: string
  name: string
  targetDate: string | null
}

/** Lazily fetch teams (cached for the lifetime of the hook). */
export function useTeams() {
  const client = useLinearClient()
  const [teams, setTeams] = useState<LinearTeam[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!client) return
    let dead = false
    client.listTeams().then(
      (t) => {
        if (!dead) setTeams(t)
      },
      (e) => {
        if (!dead) setError((e as Error).message)
      },
    )
    return () => {
      dead = true
    }
  }, [client])
  return { teams, error }
}

export function useTeamScope(teamId: string | null) {
  const client = useLinearClient()
  const [projects, setProjects] = useState<LinearProject[]>([])
  const [cycles, setCycles] = useState<LinearCycle[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!client || !teamId) {
      setProjects([])
      setCycles([])
      return
    }
    let dead = false
    setLoading(true)
    setError(null)
    client.getTeamScope(teamId).then(
      (s) => {
        if (dead) return
        setProjects(s?.projects.nodes ?? [])
        setCycles(s?.cycles.nodes ?? [])
        setLoading(false)
      },
      (e) => {
        if (!dead) {
          setError((e as Error).message)
          setLoading(false)
        }
      },
    )
    return () => {
      dead = true
    }
  }, [client, teamId])
  return { projects, cycles, loading, error }
}

export function useProjectMilestones(projectId: string | null) {
  const client = useLinearClient()
  const [milestones, setMilestones] = useState<LinearMilestone[]>([])
  const [loading, setLoading] = useState(false)
  const reload = useCallback(() => {
    if (!client || !projectId) {
      setMilestones([])
      return
    }
    let dead = false
    setLoading(true)
    client.listProjectMilestones(projectId).then(
      (m) => {
        if (!dead) {
          setMilestones(m)
          setLoading(false)
        }
      },
      () => {
        if (!dead) setLoading(false)
      },
    )
    return () => {
      dead = true
    }
  }, [client, projectId])
  useEffect(() => {
    reload()
  }, [reload])
  return { milestones, loading }
}
